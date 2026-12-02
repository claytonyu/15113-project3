/**
 * Fuzzy grading for typed answers (LEARNING.md > Flashcards and Answering).
 * An answer is correct if its edit distance to some accepted answer, after
 * normalizing both, is at most FUZZY_MAX_EDIT_RATIO of that answer's length.
 * Pure functions: no DOM access.
 */
import { FUZZY_IGNORE_CASE, FUZZY_MAX_EDIT_RATIO, FUZZY_TRIM_WHITESPACE } from '../config.ts';
import type { Question } from '../model/question.ts';

/** Grading settings. Defaults come from config; tests pass their own. */
export interface FuzzyOptions {
  maxEditRatio: number;
  ignoreCase: boolean;
  trimWhitespace: boolean;
}

export const DEFAULT_FUZZY_OPTIONS: FuzzyOptions = {
  maxEditRatio: FUZZY_MAX_EDIT_RATIO,
  ignoreCase: FUZZY_IGNORE_CASE,
  trimWhitespace: FUZZY_TRIM_WHITESPACE,
};

/** Applies the case and whitespace settings before comparing. */
export function normalizeTyped(text: string, options: FuzzyOptions = DEFAULT_FUZZY_OPTIONS): string {
  let result = text;
  if (options.ignoreCase) {
    result = result.toLowerCase();
  }
  if (options.trimWhitespace) {
    result = result.trim().replace(/\s+/g, ' ');
  }
  return result;
}

/**
 * Levenshtein distance (insertions, deletions, substitutions). Works on code
 * points so an accented letter counts as one character, not two.
 */
export function editDistance(a: string, b: string): number {
  const s = Array.from(a);
  const t = Array.from(b);
  // previous[j] is the distance between the first i-1 chars of s and first j of t.
  let previous = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const current = [i];
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      // Every index read here was written in this or the previous row.
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost);
    }
    previous = current;
  }
  return previous[t.length]!;
}

/** Returns true if `typed` is close enough to any accepted answer of `question`. */
export function isFuzzyMatch(
  question: Question,
  typed: string,
  options: FuzzyOptions = DEFAULT_FUZZY_OPTIONS,
): boolean {
  const input = normalizeTyped(typed, options);
  return question.answers.some((answer) => {
    const target = normalizeTyped(answer, options);
    const length = Array.from(target).length;
    if (length === 0) {
      return input.length === 0;
    }
    return editDistance(input, target) / length <= options.maxEditRatio;
  });
}
