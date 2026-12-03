/**
 * Per-question progress and the answer log for one question set
 * (LEARNING.md > Statistics). Everything here is plain JSON-ready data, in the
 * compact tuple shapes the spec gives, so saving (step 7) can store it as is.
 */
import { ANSWER_LOG_MAX, STATS_GRAPH_WINDOW } from '../config.ts';
import type { Question, QuestionSet } from '../model/question.ts';
import { ANSWER_FORMAT_ORDER, createFormatProgress, recordFormatAnswer, type AnswerFormat, type FormatProgress } from './formatProgress.ts';

/**
 * [shown, wrong, streak, lastSeen]. `lastSeen` is the encounter number when
 * the question was last asked; 0 means never, since encounters count from 1.
 */
export type QuestionProgress = [shown: number, wrong: number, streak: number, lastSeen: number];

/** [questionId, correct, responseMs] for one confirmed encounter. */
export type AnswerLogEntry = [questionId: string, correct: boolean, responseMs: number];

export interface AccuracyPoint {
  encounterNumber: number;
  grade: number;
  average: number;
}

/** Everything recorded for one question set. */
export interface SetStats {
  /** Total confirmed encounters, including ones trimmed from `log`. */
  encounterCount: number;
  progress: Record<string, QuestionProgress>;
  scheduling: Record<string, FormatProgress>;
  /** Oldest first, at most ANSWER_LOG_MAX entries. */
  log: AnswerLogEntry[];
}

export function createSetStats(): SetStats {
  return { encounterCount: 0, progress: {}, scheduling: {}, log: [] };
}

/** Progress for a question, or the never-asked default if it has none yet. */
export function progressFor(stats: SetStats, questionId: string): QuestionProgress {
  return Object.hasOwn(stats.progress, questionId) ? stats.progress[questionId]! : [0, 0, 0, 0];
}

/** Looks up the format state, defaulting to the first available format. */
export function schedulingFor(stats: SetStats, questionId: string): FormatProgress {
  return Object.hasOwn(stats.scheduling, questionId)
    ? stats.scheduling[questionId]!
    : createFormatProgress(ANSWER_FORMAT_ORDER);
}

/** Ranks missed cards by total misses, then by the fraction of answers missed. */
export function mostMissedQuestions(set: QuestionSet, stats: SetStats): Question[] {
  return rankMissedQuestions(set.questions, (question) => progressFor(stats, question.id));
}

/** Ranks a pooled list using the supplied source-set progress for each card. */
export function rankMissedQuestions(
  questions: readonly Question[],
  getProgress: (question: Question) => QuestionProgress,
): Question[] {
  return questions
    .map((question) => ({ question, progress: getProgress(question) }))
    .filter(({ progress }) => progress[1] > 0)
    .sort(({ progress: [shownA, wrongA] }, { progress: [shownB, wrongB] }) =>
      wrongB - wrongA || wrongB / shownB - wrongA / shownA)
    .map(({ question }) => question);
}

/** Returns globally numbered grades and their running average within the visible window. */
export function recentAccuracy(
  log: ReadonlyArray<readonly [string, boolean | number, number]>,
  encounterCount: number,
  windowSize = STATS_GRAPH_WINDOW,
): AccuracyPoint[] {
  if (windowSize <= 0) return [];
  const visible = log.slice(-windowSize);
  const first = encounterCount - visible.length + 1;
  let total = 0;
  return visible.map(([, answer], index) => {
    const grade = Number(answer);
    total += grade;
    return { encounterNumber: first + index, grade, average: total / (index + 1) };
  });
}

/** Totals for a set's statistics overview, derived from the saved progress and answer log. */
export interface StatsOverview {
  answered: number;
  cardsSeen: number;
  cardCount: number;
  recentCorrect: number;
  recentCount: number;
  /** Confirmed correct answers in a row, counting back from the latest one in the log. */
  currentStreak: number;
}
export function statsOverview(set: QuestionSet, stats: SetStats, windowSize = STATS_GRAPH_WINDOW): StatsOverview {
  const recent = windowSize > 0 ? stats.log.slice(-windowSize) : [];
  let currentStreak = 0;
  for (let index = stats.log.length - 1; index >= 0 && stats.log[index]![1]; index -= 1) currentStreak += 1;
  return {
    answered: stats.encounterCount,
    cardsSeen: set.questions.filter(({ id }) => progressFor(stats, id)[0] > 0).length,
    cardCount: set.questions.length,
    recentCorrect: recent.filter(([, correct]) => correct).length,
    recentCount: recent.length,
    currentStreak,
  };
}
/** Returns the format to use for the next prompt on this card. */
export function formatFor(stats: SetStats, questionId: string): AnswerFormat {
  return schedulingFor(stats, questionId).format;
}

/**
 * Records one confirmed answer: bumps the encounter count, updates the
 * question's progress (a wrong answer resets the streak), and appends to the
 * log, dropping the oldest entries past `logMax`. Changes `stats` in place.
 */
export function recordEncounter(
  stats: SetStats,
  questionId: string,
  correct: boolean,
  responseMs: number,
  { logMax = ANSWER_LOG_MAX, format = formatFor(stats, questionId) }: {
    logMax?: number;
    format?: AnswerFormat;
  } = {},
): void {
  const scheduling = recordFormatAnswer(schedulingFor(stats, questionId), format, correct, ANSWER_FORMAT_ORDER);
  stats.encounterCount += 1;
  const [shown, wrong, streak] = progressFor(stats, questionId);
  const progress: QuestionProgress = correct
    ? [shown + 1, wrong, streak + 1, stats.encounterCount]
    : [shown + 1, wrong + 1, 0, stats.encounterCount];
  // Use own properties even if a future custom set uses an ID like "__proto__".
  Object.defineProperty(stats.progress, questionId, { value: progress, writable: true, enumerable: true, configurable: true });
  Object.defineProperty(stats.scheduling, questionId, { value: scheduling, writable: true, enumerable: true, configurable: true });
  stats.log.push([questionId, correct, responseMs]);
  if (stats.log.length > logMax) {
    stats.log.splice(0, stats.log.length - logMax);
  }
}
