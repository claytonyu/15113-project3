import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SR_RECENCY_WEIGHT, SR_WRONG_WEIGHT } from '../../src/config.ts';
import { pickNextQuestion, questionWeight } from '../../src/learning/scheduler.ts';
import { createSetStats, recordEncounter } from '../../src/learning/stats.ts';
import type { Question } from '../../src/model/question.ts';

function q(id: string): Question {
  return { id, prompt: `Prompt ${id}`, answers: [id] };
}

const QUESTIONS = [q('a'), q('b'), q('c')];

test('questionWeight: last answer wrong counts SR_WRONG_WEIGHT, otherwise 1, plus recency', () => {
  assert.equal(questionWeight([0, 0, 0, 0], 0), 1, 'never asked');
  assert.equal(questionWeight([2, 0, 2, 5], 5), 1, 'just answered right');
  assert.equal(questionWeight([2, 1, 0, 5], 5), SR_WRONG_WEIGHT, 'just answered wrong');
  assert.equal(questionWeight([2, 1, 0, 5], 9), SR_WRONG_WEIGHT + 4 * SR_RECENCY_WEIGHT);
  assert.equal(questionWeight([0, 0, 0, 0], 3), 1 + 3 * SR_RECENCY_WEIGHT, 'unseen questions gain recency');
});

test('pickNextQuestion walks the weights in order', () => {
  const stats = createSetStats();
  assert.equal(pickNextQuestion(QUESTIONS, stats, () => 0).id, 'a');
  assert.equal(pickNextQuestion(QUESTIONS, stats, () => 0.5).id, 'b');
  assert.equal(pickNextQuestion(QUESTIONS, stats, () => 0.999999).id, 'c');
});

test('the excluded question is never picked when there is another', () => {
  const stats = createSetStats();
  for (const r of [0, 0.3, 0.6, 0.999999]) {
    assert.notEqual(pickNextQuestion(QUESTIONS, stats, () => r, 'a').id, 'a');
    assert.notEqual(pickNextQuestion(QUESTIONS, stats, () => r, 'c').id, 'c');
  }
});

test('a single question is picked even if excluded', () => {
  assert.equal(pickNextQuestion([q('only')], createSetStats(), () => 0.5, 'only').id, 'only');
});

test('an empty list throws', () => {
  assert.throws(() => pickNextQuestion([], createSetStats(), () => 0));
});

test('a question answered wrong is picked more often than ones answered right', () => {
  const stats = createSetStats();
  recordEncounter(stats, 'a', true, 0);
  recordEncounter(stats, 'b', false, 0);
  recordEncounter(stats, 'c', true, 0);
  const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
  const steps = 1000;
  for (let i = 0; i < steps; i++) {
    const id = pickNextQuestion(QUESTIONS, stats, () => i / steps).id;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  assert.ok(counts.b! > counts.a! && counts.b! > counts.c!, JSON.stringify(counts));
});
