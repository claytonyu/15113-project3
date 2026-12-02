/**
 * Multiple choice building and grading (LEARNING.md > Flashcards and Answering).
 * Pure functions: no DOM access.
 */
import { MC_OPTION_COUNT } from '../config.js';
import { shuffle } from './random.js';

/**
 * Normalizes an answer for comparison: lowercase, trimmed, and with runs
 * of whitespace collapsed to one space. "  New  York " equals "new york".
 */
export function normalizeAnswer(text) {
  return text.toLowerCase().trim().replace(/\s+/g, ' ');
}

/**
 * Builds the options for one question. Distractors are the canonical answers
 * of other questions in the set, deduplicated, and never matching any of this
 * question's accepted answers. The result always has `optionCount` entries;
 * slots that could not be filled are null and should not be displayed.
 */
export function buildOptions(question, questionSet, rng = Math.random, optionCount = MC_OPTION_COUNT) {
  const seen = new Set(question.answers.map(normalizeAnswer));
  const distractors = [];
  for (const other of questionSet.questions) {
    const candidate = other.answers[0];
    const key = normalizeAnswer(candidate);
    if (!seen.has(key)) {
      seen.add(key);
      distractors.push(candidate);
    }
  }

  const chosen = shuffle(distractors, rng).slice(0, optionCount - 1);
  const options = shuffle([question.answers[0], ...chosen], rng);
  while (options.length < optionCount) {
    options.push(null);
  }
  return options;
}

/** Returns true if `choice` matches any accepted answer of `question`. */
export function isCorrectChoice(question, choice) {
  const key = normalizeAnswer(choice);
  return question.answers.some((answer) => normalizeAnswer(answer) === key);
}
