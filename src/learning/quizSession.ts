/**
 * Asks questions from a frozen pool and records the results (LEARNING.md >
 * Flashcards and Answering, Spaced Repetition, Statistics). DOM-free, so a
 * game loop or a plain quiz page can drive it the same way:
 *
 *   const asked = session.next();       // pick a question; its timer starts
 *   const result = session.submit(text); // grade it for the reveal screen
 *   session.override(true);             // typed only: "I was right" / (false) "I was wrong"
 *   const final = session.confirm();    // "Continue": record it, return the final grade
 *
 * Nothing is recorded until `confirm`. `next` never returns the question just
 * asked when the set has another, so a retry at the same door or enemy
 * automatically gets a different question.
 */
import type { Question, QuestionSet } from '../model/question.ts';
import { isFuzzyMatch } from './fuzzy.ts';
import { buildOptions, isCorrectChoice, type McOption } from './multipleChoice.ts';
import type { Rng } from '../shared/random.ts';
import { pickNextQuestion } from './scheduler.ts';
import type { AnswerFormat } from './formatProgress.ts';
import { createSetStats, formatFor, progressFor, rankMissedQuestions, recordEncounter, type SetStats } from './stats.ts';

/** A question as it is being asked. `options` is empty for typed questions. */
export interface AskedQuestion {
  question: Question;
  setId: string;
  format: AnswerFormat;
  options: McOption[];
}

/** A graded answer, shown on the reveal screen and returned by `confirm`. */
export interface AnswerResult {
  questionId: string;
  format: AnswerFormat;
  /** What the player chose or typed. */
  answer: string;
  /** The grade that will be recorded, after any override. */
  correct: boolean;
  /** True if the player overrode the fuzzy matcher's grade. */
  overridden: boolean;
  correctAnswer: string;
  /** Time from `next` to `submit`. */
  responseMs: number;
}

/** Optional dependencies, injectable for tests and for loading saved stats later. */
export interface QuizSessionOptions {
  rng?: Rng;
  /** Milliseconds clock for response times. */
  now?: () => number;
  /** Existing progress for this set. Updated in place as answers are confirmed. */
  stats?: SetStats;
  /** Existing progress indexed by the source set's ID. */
  statsBySet?: ReadonlyMap<string, SetStats>;
  /** Publishes progress only after a confirmed answer. */
  onProgress?: (stats: SetStats, setId: string) => void;
}

interface CardSource {
  set: QuestionSet;
  questionId: string;
  stats: SetStats;
  deckSize: number;
}

export class QuizSession {
  /** Single-set callers can still access their original deck and history. */
  readonly questionSet: QuestionSet;
  readonly stats: SetStats;
  readonly questionSets: readonly QuestionSet[];
  readonly questions: readonly Question[];
  readonly statsBySet: ReadonlyMap<string, SetStats>;
  private readonly sources = new Map<string, CardSource>();
  private readonly rng: Rng;
  private readonly now: () => number;
  private readonly onProgress?: QuizSessionOptions['onProgress'];
  /** The question being asked, from `next` until `confirm`. */
  current: AskedQuestion | null = null;
  pendingResult: AnswerResult | null = null;
  private askedAt = 0;
  private lastQuestionId: string | null;
  /** Counts for this session only; lifetime counts live in `stats`. */
  answeredCount = 0;
  correctCount = 0;
  /** Confirmed misses in this session, including those outside the saved log window. */
  readonly missedQuestionIds = new Set<string>();

  /** Combines decks while retaining the source of each card for grading and scheduling. */
  constructor(questionSet: QuestionSet | QuestionSet[], options: QuizSessionOptions = {}) {
    const sets = Array.isArray(questionSet) ? questionSet : [questionSet];
    const first = sets[0];
    if (!first || sets.some((set) => set.questions.length === 0)) {
      throw new Error('A quiz session needs at least one nonempty question set.');
    }
    this.questionSet = first;
    this.questionSets = sets;
    this.rng = options.rng ?? Math.random;
    this.now = options.now ?? Date.now;
    const statsBySet = new Map<string, SetStats>();
    this.questions = sets.flatMap((set) => {
      const stats = options.statsBySet?.get(set.id) ?? (sets.length === 1 ? options.stats : undefined) ?? createSetStats();
      statsBySet.set(set.id, stats);
      return set.questions.map((question) => {
        const id = sets.length === 1 ? question.id : JSON.stringify([set.id, question.id]);
        this.sources.set(id, { set, stats, questionId: question.id, deckSize: set.questions.length });
        return sets.length === 1 ? question : { ...question, id };
      });
    });
    this.statsBySet = statsBySet;
    this.stats = statsBySet.get(first.id)!;
    this.lastQuestionId = sets.length === 1 ? this.stats.log.at(-1)?.[0] ?? null : null;
    this.onProgress = options.onProgress;
  }

  /** Ranks misses across the entire pool using each card's source-set progress. */
  mostMissedQuestions(): Question[] {
    return rankMissedQuestions(this.questions, (question) => {
      const source = this.sourceFor(question.id);
      return progressFor(source.stats, source.questionId);
    });
  }

  /** Picks the next question and starts its response timer. */
  next(questions: readonly Question[] = this.questions, preferRank = false): AskedQuestion {
    if (this.current) {
      throw new Error('A question is already open; confirm() it first.');
    }
    const question = pickNextQuestion(questions, this.stats, this.rng, this.lastQuestionId, {
      preferRank,
      sourceFor: ({ id }) => this.sourceFor(id),
    });
    const source = this.sourceFor(question.id);
    const format = formatFor(source.stats, source.questionId);
    const options = format === 'mc' ? buildOptions(question, source.set, this.rng) : [];
    this.current = { question, setId: source.set.id, format, options };
    this.lastQuestionId = question.id;
    this.askedAt = this.now();
    return this.current;
  }

  /** Grades a chosen option or typed text and holds the result until `confirm`. */
  submit(answer: string): AnswerResult {
    if (!this.current) {
      throw new Error('No question is open; call next() first.');
    }
    if (this.pendingResult) {
      throw new Error('Already answered; call confirm() first.');
    }
    const { question, format } = this.current;
    const correct = format === 'mc' ? isCorrectChoice(question, answer) : isFuzzyMatch(question, answer);
    this.pendingResult = {
      questionId: question.id,
      format,
      answer,
      correct,
      overridden: false,
      correctAnswer: question.answers[0],
      responseMs: Math.max(0, this.now() - this.askedAt),
    };
    return this.pendingResult;
  }

  /**
   * Replaces the matcher's grade on a typed answer ("I was right" passes true,
   * "I was wrong" false). Can be called again before `confirm` to undo.
   */
  override(correct: boolean): AnswerResult {
    const pending = this.pendingResult;
    if (!pending) {
      throw new Error('Nothing to override; call submit() first.');
    }
    if (pending.format !== 'typed') {
      throw new Error('Only typed answers can be overridden.');
    }
    if (correct !== pending.correct) {
      pending.correct = correct;
      pending.overridden = !pending.overridden;
    }
    return pending;
  }

  /** Records the pending result (progress, answer log) and closes the question. */
  confirm(): AnswerResult {
    const result = this.pendingResult;
    if (!result) {
      throw new Error('Nothing to confirm; call submit() first.');
    }
    const source = this.sourceFor(result.questionId);
    recordEncounter(source.stats, source.questionId, result.correct, result.responseMs, { format: result.format });
    this.answeredCount += 1;
    if (result.correct) {
      this.correctCount += 1;
    } else {
      this.missedQuestionIds.add(result.questionId);
    }
    this.pendingResult = null;
    this.current = null;
    this.onProgress?.(source.stats, source.set.id);
    return { ...result };
  }

  /** Discards an open question or reveal without recording an encounter. */
  cancel(): void {
    this.current = null;
    this.pendingResult = null;
  }

  /** Resolves the quiz's card key to the original deck and local ID. */
  private sourceFor(id: string): CardSource {
    const source = this.sources.get(id);
    if (!source) throw new Error('Question is outside this session’s pool.');
    return source;
  }
}
