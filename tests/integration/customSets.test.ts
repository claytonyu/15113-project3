/** Covers TSV parsing, browser storage, and quiz use of an imported question set. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SAMPLE_SET } from '../../src/data/sampleSet.ts';
import { Run } from '../../src/gameplay/run.ts';
import { parseQuestionSetTsv } from '../../src/learning/importTsv.ts';
import { GameStorage, type KeyValueStorage } from '../../src/persistence/storage.ts';

/** Makes the backing store survive re-creation of the persistence adapter. */
function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
  };
}

test('the importer preserves the declared card type and ordered accepted answers', () => {
  const deck = parseQuestionSetTsv(
    '\uFEFFrecall\t Table seasoning? \t Table salt \t Sodium chloride \r\n\r\nrecall\tCapital of Japan?\tTokyo\r\n',
    'Trivia',
    'trivia',
  );

  assert.equal(deck.id, 'trivia');
  assert.equal(deck.name, 'Trivia');
  assert.deepEqual(deck.questions.map(({ id, ...card }) => card), [
    { type: 'recall', prompt: 'Table seasoning?', answers: ['Table salt', 'Sodium chloride'] },
    { type: 'recall', prompt: 'Capital of Japan?', answers: ['Tokyo'] },
  ]);
  assert.equal(new Set(deck.questions.map((card) => card.id)).size, 2);
});

test('the importer ignores empty and whitespace-only columns after the last answer', () => {
  const deck = parseQuestionSetTsv([
    'recall\tTable seasoning?\tTable salt\tSodium chloride\tNaCl',
    'recall\tCapital of Japan?\tTokyo\t\t ',
    'recall\tFavorite shade?\tBlue\tNavy\t',
  ].join('\n'), 'Trivia', 'trivia');

  assert.deepEqual(deck.questions.map(({ answers }) => answers), [
    ['Table salt', 'Sodium chloride', 'NaCl'],
    ['Tokyo'],
    ['Blue', 'Navy'],
  ]);
});

test('unsupported types and missing fields report the physical row of failure', () => {
  for (const row of [
    'explain\tWhy does salt dissolve?\tWater attracts the ions',
    'multiple-choice\tCapital of Japan?\tTokyo',
    'recall\t \tTokyo',
    'recall\tCapital of Japan?',
    'recall\tCapital of Japan?\t ',
    'recall\tCapital of Japan?\t \tTokyo',
    'recall\tTable seasoning?\tTable salt\t \tSodium chloride\t',
  ]) {
    assert.throws(
      () => parseQuestionSetTsv(`recall\tTable seasoning?\tTable salt\n\n${row}`, 'Trivia', 'trivia'),
      /line 3/i,
    );
  }
  assert.throws(() => parseQuestionSetTsv('\n \n', 'Trivia', 'trivia'));
});

test('imported sets persist independently and a failed save is reported', () => {
  const disk = memoryStorage();
  const storage = new GameStorage(disk);
  const first = parseQuestionSetTsv('recall\tCapital of Japan?\tTokyo', 'Geography', 'geography');
  const second = parseQuestionSetTsv('recall\tTable seasoning?\tTable salt', 'Chemistry', 'chemistry');

  assert.equal(storage.saveCustomSet(first), true);
  assert.equal(new GameStorage(disk).saveCustomSet(second), true);
  assert.deepEqual(new GameStorage(disk).loadCustomSets().sort((a, b) => a.id.localeCompare(b.id)), [second, first]);
  assert.equal(new GameStorage(null).saveCustomSet(first), false);
});

test('runs use imported cards, save progress for their set, and keep its ID in the checkpoint', () => {
  const disk = memoryStorage();
  const storage = new GameStorage(disk);
  const imported = parseQuestionSetTsv('recall\tCapital of Japan?\tTokyo', 'Geography', 'geography');
  assert.equal(storage.saveCustomSet(imported), true);
  const questionSet = storage.loadCustomSets()[0];
  assert.ok(questionSet);
  const run = new Run({
    questionSet,
    floors: [{ id: 'import-test', map: ['#####', '#@M>#', '#####'] }],
    rng: () => 0.5,
    stats: storage.loadStats(questionSet.id),
    onProgress: (stats) => assert.equal(storage.saveStats(questionSet.id, stats), true),
    onCheckpoint: (mode, checkpoint) => assert.equal(storage.saveCheckpoint(mode, checkpoint), true),
  });

  assert.equal(run.move('right').type, 'enemy');
  const { question } = run.session.next();
  assert.equal(question.prompt, 'Capital of Japan?');
  run.session.submit('Tokyo');
  const answer = run.session.confirm();
  assert.equal(answer.correct, true);
  run.answer(answer.correct);

  const reloaded = new GameStorage(disk);
  assert.equal(reloaded.loadStats(questionSet.id).encounterCount, 1);
  assert.equal(reloaded.loadStats(SAMPLE_SET.id).encounterCount, 0);
  const checkpoint = reloaded.loadCheckpoint('sprint');
  assert.ok(checkpoint);
  assert.equal(checkpoint.setId, questionSet.id);
  const savedSet = reloaded.loadCustomSets().find((deck) => deck.id === checkpoint.setId);
  assert.ok(savedSet);
  const resumed = new Run({
    checkpoint,
    questionSet: savedSet,
    stats: reloaded.loadStats(savedSet.id),
  });
  assert.equal(resumed.session.next().question.prompt, 'Capital of Japan?');
  assert.equal(resumed.session.stats.encounterCount, 1);
});

test('a checkpoint saved before custom decks still resumes with the bundled set', () => {
  const disk = memoryStorage();
  const storage = new GameStorage(disk);
  new Run({
    floors: [{ id: 'legacy-test', map: ['####', '#@>#', '####'] }],
    onCheckpoint: (mode, checkpoint) => assert.equal(storage.saveCheckpoint(mode, checkpoint), true),
  });

  const legacy = storage.loadCheckpoint('sprint');
  assert.ok(legacy);
  delete legacy.setId;
  delete legacy.questionSets;
  assert.equal(storage.saveCheckpoint('sprint', legacy), true);

  const checkpoint = new GameStorage(disk).loadCheckpoint('sprint');
  assert.ok(checkpoint);
  assert.equal(checkpoint.setId, undefined);
  assert.equal(new Run({ checkpoint }).session.questionSet.id, SAMPLE_SET.id);
});
