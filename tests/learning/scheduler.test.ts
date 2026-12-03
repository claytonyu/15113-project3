import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickNextQuestion, questionProbabilities } from '../../src/learning/scheduler.ts';
import { createSetStats, recordEncounter } from '../../src/learning/stats.ts';
import type { Question } from '../../src/model/question.ts';
import { seededRng } from '../helpers/seededRng.ts';

function q(id: string): Question {
  return { id, prompt: `Prompt ${id}`, answers: [id] };
}

const QUESTIONS = [q('a'), q('b'), q('c')];

test('repeated misses get more weight and recovery reduces the boost', () => {
  const stats = createSetStats();
  stats.encounterCount = 30;
  stats.progress.a = [8, 5, 0, 28];
  stats.progress.b = [8, 1, 0, 29];
  stats.progress.c = [8, 5, 3, 30];
  stats.scheduling.a = { format: 'mc', promotionStreak: 0, counts: { mc: [8, 5] } };
  stats.scheduling.b = { format: 'mc', promotionStreak: 0, counts: { mc: [8, 1] } };
  stats.scheduling.c = { format: 'typed', promotionStreak: 1, counts: { mc: [7, 5], typed: [1, 0] } };

  const [frequentMiss, isolatedMiss, recovered] = questionProbabilities(QUESTIONS, stats);
  assert.ok(frequentMiss! > isolatedMiss! && isolatedMiss! > recovered!);
  assert.ok(recovered! > 0, 'recovered cards still have a positive chance');
});

test('past mistakes at a harder format do not inflate the easier format’s miss estimate', () => {
  const stats = createSetStats();
  stats.encounterCount = 40;
  stats.progress.a = [10, 5, 0, 11];
  stats.progress.b = [10, 5, 0, 12];
  stats.scheduling.a = { format: 'mc', promotionStreak: 0, counts: { mc: [6, 1], typed: [4, 4] } };
  stats.scheduling.b = { format: 'mc', promotionStreak: 0, counts: { mc: [6, 5], typed: [4, 0] } };
  const [mostlyTypedMisses, mostlyMultipleChoiceMisses] = questionProbabilities(QUESTIONS.slice(0, 2), stats);
  assert.ok(mostlyMultipleChoiceMisses! > mostlyTypedMisses!);
});

test('coverage favors unseen and overdue cards while capping how much age helps', () => {
  const stats = createSetStats();
  stats.encounterCount = 50;
  stats.progress.b = [1, 0, 1, 40];
  stats.progress.c = [1, 0, 1, 49];
  stats.scheduling.b = stats.scheduling.c = { format: 'mc', promotionStreak: 1, counts: { mc: [1, 0] } };
  const probabilities = questionProbabilities(QUESTIONS, stats, { deckSize: 6 });
  const [unseen, overdue, recent] = probabilities;
  assert.ok(unseen! > overdue! && overdue! > recent!);
  assert.ok(Math.abs(probabilities.reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
  stats.progress.b[3] = 2;
  assert.deepEqual(questionProbabilities(QUESTIONS, stats, { deckSize: 6 }), probabilities);
});

test('review rank favors the first eligible card without forcing it', () => {
  const stats = createSetStats();
  const [first, second, third] = questionProbabilities(QUESTIONS, stats, { preferRank: true });
  assert.ok(first! > second! && second! > third! && third! > 0);
  const rng = seededRng(39);
  const selections = Array.from({ length: 150 }, () => pickNextQuestion(QUESTIONS, stats, rng, null, { preferRank: true }).id);
  assert.deepEqual([...new Set(selections)].sort(), ['a', 'b', 'c']);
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
