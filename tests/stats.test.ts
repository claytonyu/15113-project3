import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANSWER_LOG_MAX, CORRECT_TO_TYPED } from '../src/config.ts';
import { createSetStats, formatFor, progressFor, recordEncounter } from '../src/learning/stats.ts';

test('new stats are empty and unseen questions get the default progress', () => {
  const stats = createSetStats();
  assert.deepEqual(stats, { encounterCount: 0, progress: {}, log: [] });
  assert.deepEqual(progressFor(stats, 'missing'), [0, 0, 0, 0]);
  assert.equal(formatFor(progressFor(stats, 'missing')), 'mc');
});

test('a correct answer bumps shown and streak and sets lastSeen', () => {
  const stats = createSetStats();
  recordEncounter(stats, 'a', true, 1200);
  assert.equal(stats.encounterCount, 1);
  assert.deepEqual(stats.progress.a, [1, 0, 1, 1]);
  assert.deepEqual(stats.log, [['a', true, 1200]]);
});

test('a wrong answer bumps wrong and resets the streak', () => {
  const stats = createSetStats();
  recordEncounter(stats, 'a', true, 10);
  recordEncounter(stats, 'b', true, 10);
  recordEncounter(stats, 'a', true, 10);
  recordEncounter(stats, 'a', false, 10);
  assert.deepEqual(stats.progress.a, [3, 1, 0, 4]);
  assert.deepEqual(stats.progress.b, [1, 0, 1, 2]);
  assert.equal(stats.encounterCount, 4);
});

test('format is typed after CORRECT_TO_TYPED correct answers in a row', () => {
  const stats = createSetStats();
  for (let i = 0; i < CORRECT_TO_TYPED; i++) {
    assert.equal(formatFor(progressFor(stats, 'a')), 'mc');
    recordEncounter(stats, 'a', true, 0);
  }
  assert.equal(formatFor(progressFor(stats, 'a')), 'typed');
  recordEncounter(stats, 'a', false, 0);
  assert.equal(formatFor(progressFor(stats, 'a')), 'mc');
});

test('the log keeps only the newest entries but the count keeps going', () => {
  const stats = createSetStats();
  for (let i = 0; i < 5; i++) {
    recordEncounter(stats, `q${i}`, i % 2 === 0, i, 3);
  }
  assert.equal(stats.encounterCount, 5);
  assert.deepEqual(stats.log, [
    ['q2', true, 2],
    ['q3', false, 3],
    ['q4', true, 4],
  ]);
});

test('the log is capped at ANSWER_LOG_MAX by default', () => {
  const stats = createSetStats();
  for (let i = 0; i < ANSWER_LOG_MAX + 2; i++) {
    recordEncounter(stats, 'a', true, i);
  }
  assert.equal(stats.log.length, ANSWER_LOG_MAX);
  assert.deepEqual(stats.log[0], ['a', true, 2]);
  assert.equal(stats.encounterCount, ANSWER_LOG_MAX + 2);
});

test('stats survive a JSON round trip unchanged', () => {
  const stats = createSetStats();
  recordEncounter(stats, 'a', true, 500);
  recordEncounter(stats, 'b', false, 900);
  assert.deepEqual(JSON.parse(JSON.stringify(stats)), stats);
});
