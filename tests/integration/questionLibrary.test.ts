/** Covers durable set selection, source-set progress, and saved study pools. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CORRECT_TO_ADVANCE } from '../../src/config.ts';
import { SAMPLE_SET } from '../../src/data/sampleSet.ts';
import { Run } from '../../src/gameplay/run.ts';
import { parseQuestionSetTsv } from '../../src/learning/importTsv.ts';
import type { QuizSession } from '../../src/learning/quizSession.ts';
import { ReviewRun } from '../../src/learning/reviewRun.ts';
import { createSetStats, recordEncounter } from '../../src/learning/stats.ts';
import type { QuestionSet } from '../../src/model/question.ts';
import { GameStorage, type KeyValueStorage } from '../../src/persistence/storage.ts';

/** Creates a backing store shared by separate simulated page loads. */
function memoryStorage(): KeyValueStorage {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => { entries.set(key, value); },
    removeItem: (key) => { entries.delete(key); },
  };
}

const FLOOR = { id: 'library-test', map: ['#####', '#@M>#', '#####'] };
const LEGACY_CUSTOM_SETS_KEY = 'dungeon-flashcards:custom-sets:v1';

/** Creates a bundled set returned by the asynchronous first-run loader. */
function bundledSet(id: string): QuestionSet {
  return studySet(id, `Question for ${id}?`, `Answer for ${id}`);
}

/** Makes a set with the same local card ID used by other test sets. */
function studySet(id: string, prompt: string, answer: string): QuestionSet {
  return { id, name: id, questions: [{ id: 'card', prompt, answers: [answer], type: 'recall' }] };
}

/** Answers the open question and records the outcome. */
function confirm(session: QuizSession, answer: string) {
  session.submit(answer);
  return session.confirm();
}

test('the library includes the starter and previously imported sets and remembers deselection', () => {
  const disk = memoryStorage();
  const storage = new GameStorage(disk);
  const imported = parseQuestionSetTsv('recall\tColor of a clear sky?\tBlue', 'Weather', 'weather');
  disk.setItem(LEGACY_CUSTOM_SETS_KEY, JSON.stringify([imported]));

  const library = storage.loadQuestionLibrary();
  assert.deepEqual(library.sets.map(({ id }) => id), [SAMPLE_SET.id, imported.id]);
  assert.deepEqual(library.selectedIds, [SAMPLE_SET.id]);
  const empty = { id: 'draft', name: 'Draft', questions: [] };
  const sets = [...library.sets, empty];
  const selectedIds = [SAMPLE_SET.id, imported.id];
  assert.equal(storage.saveQuestionLibrary({ sets, selectedIds }), true);
  assert.deepEqual(new GameStorage(disk).loadQuestionLibrary(), { sets, selectedIds });

  assert.equal(storage.saveQuestionLibrary({ sets, selectedIds: [] }), true);
  assert.deepEqual(new GameStorage(disk).loadQuestionLibrary(), { sets, selectedIds: [] });
});

test('a first-run library loads and selects every bundled deck, even without storage', async () => {
  const bundled = ['chess', 'capitals', 'geometry'].map(bundledSet);
  const storage = new GameStorage(null);
  const library = await storage.initializeQuestionLibrary(async () => bundled);
  assert.deepEqual(library.sets, bundled);
  assert.deepEqual(library.selectedIds, bundled.map(({ id }) => id));
  assert.deepEqual(storage.loadQuestionLibrary(), library);
});

test('the first library edit preserves the original cards in legacy checkpoints', () => {
  const disk = memoryStorage();
  const storage = new GameStorage(disk);
  const imported = studySet('geography', 'Capital of Chile?', 'Santiago');
  disk.setItem(LEGACY_CUSTOM_SETS_KEY, JSON.stringify([imported]));
  new Run({
    questionSet: imported,
    floors: [FLOOR],
    onCheckpoint: (mode, saved) => assert.equal(storage.saveCheckpoint(mode, saved), true),
  });
  const legacy = storage.loadCheckpoint('sprint');
  assert.ok(legacy);
  delete legacy.questionSets;
  assert.equal(storage.saveCheckpoint('sprint', legacy), true);

  const { sets } = storage.loadQuestionLibrary();
  assert.equal(storage.saveQuestionLibrary({ sets: sets.filter(({ id }) => id !== imported.id), selectedIds: [] }), true);
  const reloaded = new GameStorage(disk);
  assert.equal(reloaded.loadQuestionLibrary().sets.some(({ id }) => id === imported.id), false);
  const saved = reloaded.loadCheckpoint('sprint');
  assert.ok(saved);
  assert.deepEqual(saved.questionSets, [imported]);
  assert.equal(new Run({ checkpoint: saved }).session.next().question.prompt, 'Capital of Chile?');
});

test('combined quizzes route progress and review to the originating set when local IDs match', () => {
  const storage = new GameStorage(memoryStorage());
  const geography = studySet('geography', 'Capital of Chile?', 'Santiago');
  const music = studySet('music', 'How fast is the music?', 'Tempo');
  const questionSets = [geography, music];
  const statsBySet = new Map(questionSets.map(({ id }) => [id, storage.loadStats(id)]));
  const onProgress = (stats: ReturnType<GameStorage['loadStats']>, setId: string) => {
    assert.equal(storage.saveStats(setId, stats), true);
  };
  const run = new Run({ questionSets, statsBySet, floors: [FLOOR], rng: () => 0, onProgress });

  assert.equal(run.session.next().question.prompt, 'Capital of Chile?');
  assert.equal(confirm(run.session, 'zzzz').correct, false);
  assert.equal(run.session.next().question.prompt, 'How fast is the music?');
  assert.equal(confirm(run.session, 'Tempo').correct, true);
  assert.deepEqual(storage.loadStats(geography.id).log.map(([id, correct]) => [id, correct]), [['card', false]]);
  assert.deepEqual(storage.loadStats(music.id).log.map(([id, correct]) => [id, correct]), [['card', true]]);

  const review = new ReviewRun(run.session, { rng: () => 0, onProgress });
  assert.deepEqual(review.remainingQuestions.map(({ prompt }) => prompt), ['Capital of Chile?']);
  const reviewed = review.session.next(review.remainingQuestions);
  const answer = confirm(review.session, reviewed.question.answers[0]);
  review.answer(answer.questionId, answer.correct);
  assert.equal(storage.loadStats(geography.id).encounterCount, 2);
  assert.equal(storage.loadStats(music.id).encounterCount, 1);
});

test('distractors come only from the source set in a combined quiz', () => {
  const music = studySet('music', 'How fast is the music?', 'Tempo');
  music.questions.push({ id: 'second', prompt: 'How loud is the music?', answers: ['Dynamics'] });
  const geography = studySet('geography', 'Capital of Chile?', 'Santiago');
  const run = new Run({ questionSets: [music, geography], floors: [FLOOR], rng: () => 0 });
  const first = run.session.next();

  assert.equal(first.question.prompt, 'How fast is the music?');
  assert.deepEqual(new Set(first.options.filter(Boolean)), new Set(['Tempo', 'Dynamics']));
});

test('mastery from a single-set run is applied only to the matching set in a combined quiz', () => {
  const geography = studySet('geography', 'Capital of Chile?', 'Santiago');
  const music = studySet('music', 'How fast is the music?', 'Tempo');
  const stats = createSetStats();
  for (let attempt = 0; attempt < CORRECT_TO_ADVANCE; attempt++) {
    recordEncounter(stats, 'card', true, 0, { format: 'mc' });
  }
  const run = new Run({
    questionSets: [geography, music],
    statsBySet: new Map([[geography.id, stats]]),
    floors: [FLOOR],
    rng: () => 0,
  });

  const first = run.session.next();
  confirm(run.session, first.question.answers[0]);
  const second = run.session.next();
  assert.deepEqual(new Map([first, second].map(({ setId, format }) => [setId, format])), new Map([
    [geography.id, 'typed'],
    [music.id, 'mc'],
  ]));
});

test('a modern combined checkpoint resumes the original cards after library edits and deletion', () => {
  const storage = new GameStorage(memoryStorage());
  const geography = studySet('geography', 'Capital of Chile?', 'Santiago');
  const music = studySet('music', 'How fast is the music?', 'Tempo');
  const questionSets = [geography, music];
  assert.equal(storage.saveQuestionLibrary({ sets: questionSets, selectedIds: ['geography', 'music'] }), true);
  new Run({
    questionSets,
    floors: [FLOOR],
    onCheckpoint: (mode, saved) => assert.equal(storage.saveCheckpoint(mode, saved), true),
  });

  const edited = studySet('geography', 'Capital of Norway?', 'Oslo');
  assert.equal(storage.saveQuestionLibrary({ sets: [edited], selectedIds: [edited.id] }), true);
  const checkpoint = storage.loadCheckpoint('sprint');
  assert.ok(checkpoint);
  assert.deepEqual(checkpoint.questionSets, questionSets);
  const resumed = new Run({ checkpoint, rng: () => 0 });
  const first = resumed.session.next();
  assert.equal(first.question.prompt, 'Capital of Chile?');
  confirm(resumed.session, first.question.answers[0]);
  assert.equal(resumed.session.next().question.prompt, 'How fast is the music?');
  const fresh = new Run({ questionSets: storage.loadQuestionLibrary().sets, floors: [FLOOR] });
  assert.equal(fresh.session.next().question.prompt, 'Capital of Norway?');
});
