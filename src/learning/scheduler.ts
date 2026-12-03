/** Blends performance and coverage to draw the next question. */
import {
  SR_COVERAGE_BONUS_CAP,
  SR_LAST_MISS_BONUS,
  SR_MISS_RATE_WEIGHT,
  SR_PERFORMANCE_SHARE,
  SR_PRIOR_ATTEMPTS,
  SR_PRIOR_MISSES,
  SR_REVIEW_RANK_BONUS,
  SR_STREAK_DAMPING,
  SR_UNSEEN_WEIGHT,
} from '../config.ts';
import type { Question } from '../model/question.ts';
import type { Rng } from '../shared/random.ts';
import { progressFor, schedulingFor, type SetStats } from './stats.ts';

interface SelectionOptions {
  /** Size of the study set before filtering for a review or repeat. */
  deckSize?: number;
  /** Apply a soft preference to an already ranked review pool. */
  preferRank?: boolean;
  /** Source-set history and size when the pool contains cards from multiple sets. */
  sourceFor?: (card: Question) => { stats: SetStats; questionId: string; deckSize: number };
}

/** Boosts practice at the current format and gives a recently missed card a second chance. */
function performanceWeight(stats: SetStats, questionId: string): number {
  const [shown, , streak] = progressFor(stats, questionId);
  const { format, counts } = schedulingFor(stats, questionId);
  const [formatShown, formatWrong] = counts[format] ?? [0, 0];
  const missRate = (formatWrong + SR_PRIOR_MISSES) / (formatShown + SR_PRIOR_ATTEMPTS);
  const lastWasWrong = shown > 0 && streak === 0;
  return 1 + SR_MISS_RATE_WEIGHT * missRate / (1 + SR_STREAK_DAMPING * streak)
    + (lastWasWrong ? SR_LAST_MISS_BONUS : 0);
}

/** Prioritizes unseen or overdue cards without letting long gaps dominate. */
function coverageWeight(stats: SetStats, questionId: string, deckSize: number): number {
  const [, , , lastSeen] = progressFor(stats, questionId);
  if (lastSeen === 0) return SR_UNSEEN_WEIGHT;
  return 1 + Math.min((stats.encounterCount - lastSeen) / deckSize, SR_COVERAGE_BONUS_CAP);
}

/** Returns the probability of each eligible card, in pool order. */
export function questionProbabilities(
  questions: readonly Question[],
  stats: SetStats,
  { deckSize = questions.length, preferRank = false, sourceFor }: SelectionOptions = {},
): number[] {
  const weights = questions.map((card, index) => {
    const source = sourceFor?.(card) ?? { stats, questionId: card.id, deckSize };
    const rankWeight = preferRank ? 1 + SR_REVIEW_RANK_BONUS / (index + 1) : 1;
    return {
      performance: performanceWeight(source.stats, source.questionId) * rankWeight,
      coverage: coverageWeight(source.stats, source.questionId, source.deckSize),
    };
  });
  const performanceTotal = weights.reduce((sum, weight) => sum + weight.performance, 0);
  const coverageTotal = weights.reduce((sum, weight) => sum + weight.coverage, 0);
  return weights.map(({ performance, coverage }) =>
    SR_PERFORMANCE_SHARE * performance / performanceTotal
      + (1 - SR_PERFORMANCE_SHARE) * coverage / coverageTotal);
}

/**
 * Weighted random pick from `questions`. `excludeId` is skipped when there is
 * any other question, so retries and back-to-back asks get a different one.
 */
export function pickNextQuestion(
  questions: readonly Question[],
  stats: SetStats,
  rng: Rng = Math.random,
  excludeId: string | null = null,
  options: SelectionOptions = {},
): Question {
  const others = questions.filter((q) => q.id !== excludeId);
  const pool = others.length > 0 ? others : questions;
  const first = pool[0];
  if (!first) {
    throw new Error('Cannot pick from an empty question list.');
  }
  const probabilities = questionProbabilities(pool, stats, { deckSize: questions.length, ...options });
  let roll = rng();
  for (const [i, probability] of probabilities.entries()) {
    roll -= probability;
    if (roll < 0) {
      return pool[i]!;
    }
  }
  // Only reached through floating-point rounding when rng() is close to 1.
  return pool[pool.length - 1] ?? first;
}
