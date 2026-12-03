/**
 * Asks questions from one set and records the results (LEARNING.md >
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
import { createSetStats, formatFor, recordEncounter, type SetStats } from './stats.ts';

/** A question as it is being asked. `options` is empty for typed questions. */
export interface AskedQuestion {
  question: Question;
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
  /** Publishes progress only after a confirmed answer. */
  onProgress?: (stats: SetStats) => void;
}

export class QuizSession {
  readonly questionSet: QuestionSet;
  readonly stats: SetStats;
  private readonly rng: Rng;
  private readonly now: () => number;
  private readonly onProgress?: (stats: SetStats) => void;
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

  constructor(questionSet: QuestionSet, options: QuizSessionOptions = {}) {
    if (questionSet.questions.length === 0) {
      throw new Error(`Question set ${questionSet.id} has no questions.`);
    }
    this.questionSet = questionSet;
    this.rng = options.rng ?? Math.random;
    this.now = options.now ?? Date.now;
    this.stats = options.stats ?? createSetStats();
    this.lastQuestionId = this.stats.log.at(-1)?.[0] ?? null;
    this.onProgress = options.onProgress;
  }

  /** Picks the next question and starts its response timer. */
  next(questions: readonly Question[] = this.questionSet.questions, preferRank = false): AskedQuestion {
    if (this.current) {
      throw new Error('A question is already open; confirm() it first.');
    }
    const question = pickNextQuestion(questions, this.stats, this.rng, this.lastQuestionId, {
      preferRank,
      deckSize: this.questionSet.questions.length,
    });
    const format = formatFor(this.stats, question.id);
    const options = format === 'mc' ? buildOptions(question, this.questionSet, this.rng) : [];
    this.current = { question, format, options };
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
    recordEncounter(this.stats, result.questionId, result.correct, result.responseMs, { format: result.format });
    this.answeredCount += 1;
    if (result.correct) {
      this.correctCount += 1;
    } else {
      this.missedQuestionIds.add(result.questionId);
    }
    this.pendingResult = null;
    this.current = null;
    this.onProgress?.(this.stats);
    return { ...result };
  }

  /** Discards an open question or reveal without recording an encounter. */
  cancel(): void {
    this.current = null;
    this.pendingResult = null;
  }
}
