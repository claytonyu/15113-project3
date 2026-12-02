/**
 * Picks the next question (LEARNING.md > Spaced Repetition).
 * PLACEHOLDER: the user deferred the exact formula. `questionWeight` is the one
 * place to change it; everything else only does a weighted random pick.
 */
import { SR_RECENCY_WEIGHT, SR_WRONG_WEIGHT } from '../config.ts';
import type { Question } from '../model/question.ts';
import type { Rng } from '../shared/random.ts';
import { progressFor, type QuestionProgress, type SetStats } from './stats.ts';

/**
 * Relative chance of asking a question. A question whose last answer was wrong
 * counts SR_WRONG_WEIGHT instead of 1, and every question gains
 * SR_RECENCY_WEIGHT per encounter since it last appeared, so nothing starves.
 */
export function questionWeight(progress: QuestionProgress, encounterCount: number): number {
  const [shown, , streak, lastSeen] = progress;
  const lastWasWrong = shown > 0 && streak === 0;
  const base = lastWasWrong ? SR_WRONG_WEIGHT : 1;
  return base + SR_RECENCY_WEIGHT * (encounterCount - lastSeen);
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
): Question {
  const others = questions.filter((q) => q.id !== excludeId);
  const pool = others.length > 0 ? others : questions;
  const first = pool[0];
  if (!first) {
    throw new Error('Cannot pick from an empty question list.');
  }
  const weights = pool.map((q) => questionWeight(progressFor(stats, q.id), stats.encounterCount));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = rng() * total;
  // weights has one entry per pool item, so both lookups are in range.
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i]!;
    if (roll < 0) {
      return pool[i]!;
    }
  }
  // Only reached through floating-point rounding when rng() is close to 1.
  return pool[pool.length - 1] ?? first;
}
