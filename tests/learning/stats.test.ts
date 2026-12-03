import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANSWER_LOG_MAX, CORRECT_TO_ADVANCE, STATS_GRAPH_WINDOW } from '../../src/config.ts';
import type { QuestionSet } from '../../src/model/question.ts';
import { createSetStats, formatFor, progressFor, recentAccuracy, recordEncounter, statsOverview } from '../../src/learning/stats.ts';

test('new stats are empty and unseen questions get the default progress', () => {
  const stats = createSetStats();
  assert.deepEqual(stats, { encounterCount: 0, progress: {}, scheduling: {}, log: [] });
  assert.deepEqual(progressFor(stats, 'missing'), [0, 0, 0, 0]);
  assert.equal(formatFor(stats, 'missing'), 'mc');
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

test('a typed miss demotes the card without adding a miss to its multiple-choice history', () => {
  const stats = createSetStats();
  for (let i = 0; i < CORRECT_TO_ADVANCE; i++) {
    assert.equal(formatFor(stats, 'a'), 'mc');
    recordEncounter(stats, 'a', true, 0);
  }
  assert.equal(formatFor(stats, 'a'), 'typed');
  recordEncounter(stats, 'a', false, 0);
  assert.equal(formatFor(stats, 'a'), 'mc');
  assert.deepEqual(stats.scheduling.a?.counts, { mc: [CORRECT_TO_ADVANCE, 0], typed: [1, 1] });
  assert.deepEqual(stats.progress.a?.slice(0, 3), [CORRECT_TO_ADVANCE + 1, 1, 0]);
});

test('the log keeps only the newest entries but the count keeps going', () => {
  const stats = createSetStats();
  for (let i = 0; i < 5; i++) {
    recordEncounter(stats, `q${i}`, i % 2 === 0, i, { logMax: 3 });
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

test('the recent graph keeps global encounter numbers after log truncation', () => {
  const stats = createSetStats();
  const encounters = ANSWER_LOG_MAX + 4;
  for (let i = 0; i < encounters; i++) recordEncounter(stats, 'a', i % 2 === 0, 1);
  const points = recentAccuracy(stats.log, stats.encounterCount);
  assert.equal(points.length, STATS_GRAPH_WINDOW);
  assert.equal(points[0]?.encounterNumber, encounters - STATS_GRAPH_WINDOW + 1);
  assert.deepEqual(points.at(-1), { encounterNumber: encounters, grade: 0, average: 0.5 });
});

test('accuracy averages the visible grades and supports intermediate scores', () => {
  assert.deepEqual(recentAccuracy([['a', 1, 0], ['b', false, 0], ['c', 0.5, 0]], 12, 2), [
    { encounterNumber: 11, grade: 0, average: 0 },
    { encounterNumber: 12, grade: 0.5, average: 0.25 },
  ]);
  assert.deepEqual(recentAccuracy([], 0), []);
});

function overviewSet(...ids: string[]): QuestionSet {
  return { id: 'set', name: 'Set', questions: ids.map((id) => ({ id, prompt: id, answers: [id] })) };
}

test('the overview of empty stats has no answers, seen cards, or streak', () => {
  assert.deepEqual(statsOverview(overviewSet('a', 'b', 'c'), createSetStats()), {
    answered: 0,
    cardsSeen: 0,
    cardCount: 3,
    recentCorrect: 0,
    recentCount: 0,
    currentStreak: 0,
  });
});

test('the overview counts only seen cards that belong to the set', () => {
  const stats = createSetStats();
  recordEncounter(stats, 'a', true, 0);
  recordEncounter(stats, 'a', false, 0);
  recordEncounter(stats, 'other', true, 0);
  stats.progress.b = [0, 0, 0, 0];
  const overview = statsOverview(overviewSet('a', 'b', 'c'), stats);
  assert.equal(overview.cardsSeen, 1);
  assert.equal(overview.cardCount, 3);
});

test('the overview recent totals use only the last windowSize log entries', () => {
  const stats = createSetStats();
  for (const correct of [true, true, false, true, false]) recordEncounter(stats, 'a', correct, 0);
  const set = overviewSet('a');
  const overview = statsOverview(set, stats, 3);
  assert.equal(overview.recentCount, 3);
  assert.equal(overview.recentCorrect, 1);
  const empty = statsOverview(set, stats, 0);
  assert.equal(empty.recentCount, 0);
  assert.equal(empty.recentCorrect, 0);
});

test('the overview streak counts trailing correct answers and stops at the latest miss', () => {
  const stats = createSetStats();
  const set = overviewSet('a');
  for (const correct of [true, false, true, true, true]) recordEncounter(stats, 'a', correct, 0);
  assert.equal(statsOverview(set, stats).currentStreak, 3);
  recordEncounter(stats, 'a', false, 0);
  assert.equal(statsOverview(set, stats).currentStreak, 0);
});

test('the overview answered count includes encounters trimmed from the log', () => {
  const stats = createSetStats();
  for (let i = 0; i < 5; i++) recordEncounter(stats, 'a', true, 0, { logMax: 2 });
  const overview = statsOverview(overviewSet('a'), stats);
  assert.equal(stats.log.length, 2);
  assert.equal(overview.answered, 5);
  assert.equal(overview.currentStreak, 2);
});
