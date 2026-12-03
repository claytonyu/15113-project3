import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FUZZY_MAX_EDIT_RATIO } from '../../src/config.ts';
import { editDistance, isFuzzyMatch, normalizeTyped, type FuzzyOptions } from '../../src/learning/fuzzy.ts';
import type { Question } from '../../src/model/question.ts';

function q(...answers: [string, ...string[]]): Question {
  return { id: 'q', prompt: 'Prompt', answers };
}

const STRICT: FuzzyOptions = { maxEditRatio: 0, ignoreCase: false, trimWhitespace: false };

test('normalizeTyped follows the case and whitespace settings', () => {
  assert.equal(normalizeTyped('  New   York '), 'new york');
  assert.equal(normalizeTyped('  New   York ', STRICT), '  New   York ');
  assert.equal(normalizeTyped(' A  b ', { ...STRICT, ignoreCase: true }), ' a  b ');
  assert.equal(normalizeTyped(' A  b ', { ...STRICT, trimWhitespace: true }), 'A b');
});

test('editDistance counts insertions, deletions and substitutions', () => {
  assert.equal(editDistance('kitten', 'sitting'), 3);
  assert.equal(editDistance('', 'abc'), 3);
  assert.equal(editDistance('abc', ''), 3);
  assert.equal(editDistance('same', 'same'), 0);
  assert.equal(editDistance('flaw', 'lawn'), 2);
});

test('editDistance treats an accented letter as one character', () => {
  assert.equal(editDistance('Brasília', 'Brasilia'), 1);
  assert.equal(editDistance('é', ''), 1);
});

test('exact and normalized answers are correct', () => {
  assert.equal(isFuzzyMatch(q('Paris'), 'Paris'), true);
  assert.equal(isFuzzyMatch(q('Paris'), '  PARIS '), true);
  assert.equal(isFuzzyMatch(q('New York'), 'new   york'), true);
});

test('any accepted answer can match', () => {
  const question = q('Washington, D.C.', 'Washington DC');
  assert.equal(isFuzzyMatch(question, 'washington dc'), true);
  assert.equal(isFuzzyMatch(question, 'Washington, D.C.'), true);
  assert.equal(isFuzzyMatch(question, 'Seattle'), false);
});

test('typos up to FUZZY_MAX_EDIT_RATIO of the answer length are correct', () => {
  const answer = 'abcdefghijklmnopqrst';
  const allowed = Math.floor(FUZZY_MAX_EDIT_RATIO * answer.length);
  const withTypos = (n: number): string => 'x'.repeat(n) + answer.slice(n);
  assert.equal(isFuzzyMatch(q(answer), withTypos(allowed)), true);
  assert.equal(isFuzzyMatch(q(answer), withTypos(allowed + 1)), false);
});

test('the ratio boundary is inclusive', () => {
  const options: FuzzyOptions = { ...STRICT, maxEditRatio: 0.25 };
  assert.equal(isFuzzyMatch(q('abcd'), 'abcx', options), true);
  assert.equal(isFuzzyMatch(q('abcd'), 'abxx', options), false);
});

test('case and whitespace count as edits when their settings are off', () => {
  assert.equal(isFuzzyMatch(q('Paris'), 'paris', STRICT), false);
  assert.equal(isFuzzyMatch(q('Paris'), ' Paris', STRICT), false);
  assert.equal(isFuzzyMatch(q('Paris'), 'Paris', STRICT), true);
});

test('blank and unrelated answers are wrong', () => {
  assert.equal(isFuzzyMatch(q('Canberra'), ''), false);
  assert.equal(isFuzzyMatch(q('Canberra'), '   '), false);
  assert.equal(isFuzzyMatch(q('Canberra'), 'Sydney'), false);
});
