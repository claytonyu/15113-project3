/** Exercises the storage adapter and real run/quiz transitions without a browser. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POWERUP_DEFINITIONS } from '../../src/config.ts';
import { SAMPLE_SET } from '../../src/data/sampleSet.ts';
import { Run, type RunOptions } from '../../src/gameplay/run.ts';
import type { QuizSession } from '../../src/learning/quizSession.ts';
import { createSetStats, formatFor, recordEncounter } from '../../src/learning/stats.ts';
import { Armor, Powerup, Weapon } from '../../src/model/gameObjects.ts';
import { GameStorage, type KeyValueStorage } from '../../src/persistence/storage.ts';

class MemoryStorage implements KeyValueStorage {
  readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

/** Makes an enclosed test floor with predictable movement. */
function floor(id: string, contents: string) {
  const wall = '#'.repeat(contents.length + 2);
  return { id, map: [wall, `#${contents}#`, wall] };
}

/** Wires the run to the storage adapter the same way as the browser. */
function connectedRun(storage: GameStorage, options: RunOptions) {
  return new Run({
    rng: () => 0.5,
    stats: storage.loadStats(SAMPLE_SET.id),
    onProgress: (stats) => assert.equal(storage.saveStats(SAMPLE_SET.id, stats), true),
    onCheckpoint: (mode, checkpoint) => assert.equal(storage.saveCheckpoint(mode, checkpoint), true),
    ...options,
  });
}

/** Submits and confirms a real quiz answer. */
function confirm(session: QuizSession, correct: boolean) {
  const { question } = session.next();
  session.submit(correct ? question.answers[0] : 'zzzz-not-an-answer');
  const answer = session.confirm();
  assert.equal(answer.correct, correct);
  return answer;
}

test('a floor transition saves entry state and a resume never regenerates that layout', () => {
  const disk = new MemoryStorage();
  const storage = new GameStorage(disk);
  const map = floor('historical-layout', '@.+sc.r>');
  const run = connectedRun(storage, { floors: [floor('start', '@>'), map] });
  assert.equal(storage.loadCheckpoint('sprint')?.floorNumber, 1);
  assert.equal(run.move('right').type, 'exit');
  const missed = confirm(run.session, false);
  run.answer(missed.correct);

  run.player.weapon = new Weapon({ id: 'trial', name: 'Trial sword', damage: 2, missChance: 0.1, doubleChance: 0.15 });
  run.player.armor = new Armor({ id: 'trial', name: 'Trial armor', dodgeChance: 0.2 });
  run.player.inventory.push(new Powerup(POWERUP_DEFINITIONS.double_down));
  run.player.doubleDownArmed = true;
  run.player.loseHp(3.5);
  run.player.gainXp(5);
  assert.equal(run.move('right').type, 'exit');
  run.answer(confirm(run.session, true).correct);
  const reloadedStorage = new GameStorage(disk);
  const saved = reloadedStorage.loadCheckpoint('sprint');
  assert.ok(saved);
  assert.equal(saved.floorNumber, 2);
  assert.deepEqual(saved.definition, map);
  assert.equal(saved.totalFloors, 2);
  assert.deepEqual(saved.missedQuestionIds, [missed.questionId]);
  assert.equal(saved.includeReviewEnemies, true);

  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'door');
  run.answer(confirm(run.session, true).correct);
  assert.equal(run.floor.doors[0]?.open, true);
  assert.equal(run.move('right').type, 'moved');
  run.player.loseHp(2);
  run.player.inventory.length = 0;

  const resumed = connectedRun(reloadedStorage, {
    checkpoint: saved,
    rng: () => { throw new Error('Restoring the current floor must not consume RNG'); },
  });
  assert.notDeepEqual(run.floor.player, run.floor.entrance);
  assert.deepEqual(resumed.floor.player, resumed.floor.entrance);
  assert.equal(resumed.floor.doors[0]?.open, false);
  assert.equal(resumed.floor.chests.length, 1);
  assert.deepEqual(resumed.floor.enemies.map((enemy) => enemy.role), ['main', 'review']);
  assert.equal(resumed.player.hp, saved.player.hp);
  assert.equal(resumed.player.maxHp, saved.player.maxHp);
  assert.equal(resumed.player.xp, saved.player.xp);
  assert.equal(resumed.player.streak, saved.player.streak);
  assert.deepEqual({ ...resumed.player.weapon }, saved.player.equipment.weapon);
  assert.deepEqual({ ...resumed.player.armor }, saved.player.equipment.armor);
  assert.deepEqual(resumed.player.inventory.map((item) => ({ ...item })), saved.player.inventory);
  assert.equal(resumed.player.doubleDownArmed, true);
  assert.equal(resumed.canReview, false);
  assert.equal(resumed.floorsCleared, 1);
  assert.equal(resumed.questionsAnswered, 2);
  assert.equal(resumed.correctCount, 1);
  assert.equal(resumed.session.stats.encounterCount, 3, 'learning persists even when floor play rolls back');
  assert.deepEqual([...resumed.session.missedQuestionIds], [missed.questionId]);
  assert.deepEqual(reloadedStorage.loadCheckpoint('sprint'), saved);
});

test('sprint and endless slots resume independently and terminal results remove just their slot', () => {
  const storage = new GameStorage(new MemoryStorage());
  const endless = connectedRun(storage, { mode: 'endless' });
  const endlessCheckpoint = storage.loadCheckpoint('endless');
  assert.ok(endlessCheckpoint);
  const sprint = connectedRun(storage, { floors: [floor('last-floor', '@>')] });
  assert.equal(sprint.move('right').type, 'exit');
  sprint.answer(confirm(sprint.session, true).correct);
  assert.equal(sprint.status, 'won');
  assert.equal(storage.loadCheckpoint('sprint'), null);
  assert.deepEqual(storage.loadCheckpoint('endless'), endlessCheckpoint);

  connectedRun(storage, { floors: [floor('next-sprint', '@>')] });
  endless.end();
  assert.equal(storage.loadCheckpoint('endless'), null);
  assert.equal(storage.loadCheckpoint('sprint')?.definition.id, 'next-sprint');
});

test('normal review saves confirmed learning answers after death clears the run', () => {
  const disk = new MemoryStorage();
  const storage = new GameStorage(disk);
  const run = connectedRun(storage, { floors: [floor('fight', '@M>')] });
  run.player.loseHp(run.player.hp - 1);
  assert.equal(run.move('right').type, 'enemy');
  const missed = confirm(run.session, false);
  run.answer(missed.correct);
  assert.equal(run.status, 'lost');
  assert.equal(storage.loadCheckpoint('sprint'), null);
  const review = run.startReview();
  assert.ok(review);
  assert.equal(review.remainingQuestions[0]?.id, missed.questionId);
  review.session.submit(review.session.next(review.remainingQuestions).question.answers[0]);
  assert.equal(new GameStorage(disk).loadStats(SAMPLE_SET.id).encounterCount, 1, 'an open reveal is not saved');
  const answer = review.session.confirm();
  review.answer(answer.questionId, answer.correct);
  assert.deepEqual(new GameStorage(disk).loadStats(SAMPLE_SET.id).log.map((entry) => entry.slice(0, 2)), [
    [missed.questionId, false], [missed.questionId, true],
  ]);
});

test('debug mode ignores and never overwrites normal progress or checkpoints', () => {
  const disk = new MemoryStorage();
  const storage = new GameStorage(disk);
  const active = connectedRun(storage, { mode: 'endless' });
  confirm(active.session, true);
  const checkpoint = storage.loadCheckpoint('endless');
  assert.ok(checkpoint);
  const persisted = new Map(disk.data);

  const debug = connectedRun(storage, { debug: true, checkpoint, floors: [floor('debug-only', '@M>')] });
  assert.equal(debug.floor.id, 'debug-only');
  assert.equal(debug.session.stats.encounterCount, 0);
  assert.equal(debug.move('right').type, 'enemy');
  assert.equal(debug.debugAnswer(true)?.kind, 'fight');
  debug.answer(confirm(debug.session, true).correct);
  debug.end();
  assert.deepEqual(disk.data, persisted);
});

test('version-one learning data retains its progress without inventing format-specific counts', () => {
  const disk = new MemoryStorage();
  const legacy = {
    encounterCount: 5,
    progress: { learning: [1, 0, 1, 5], mastered: [4, 1, 3, 4] },
    log: [
      ['mastered', false, 15],
      ['mastered', true, 12],
      ['mastered', true, 9],
      ['mastered', true, 10],
      ['learning', true, 16],
    ],
  };
  disk.setItem('dungeon-flashcards:stats:v1', JSON.stringify({ first: legacy, other: legacy }));
  const storage = new GameStorage(disk);

  const migrated = storage.loadStats('first');
  assert.equal(migrated.encounterCount, legacy.encounterCount);
  assert.deepEqual(migrated.log, legacy.log);
  assert.deepEqual(migrated.progress, legacy.progress);
  assert.equal(formatFor(migrated, 'mastered'), 'typed');
  assert.equal(formatFor(migrated, 'learning'), 'mc');
  assert.deepEqual(migrated.scheduling.mastered?.counts, {});
  assert.deepEqual(migrated.scheduling.learning?.counts, {});

  recordEncounter(migrated, 'learning', true, 7);
  assert.equal(formatFor(migrated, 'learning'), 'typed', 'retains a correct answer toward first promotion');
  recordEncounter(migrated, 'mastered', false, 19);
  assert.equal(formatFor(migrated, 'mastered'), 'mc');
  assert.deepEqual(migrated.scheduling.mastered?.counts, { typed: [1, 1] });
  assert.equal(storage.saveStats('first', migrated), true);
  assert.ok(disk.getItem('dungeon-flashcards:stats:v2'));
  assert.deepEqual(storage.loadStats('first'), migrated);
  assert.deepEqual(storage.loadStats('other').progress, legacy.progress);
});

test('bad saves and unavailable storage fall back without disturbing a different mode or set', () => {
  const disk = new MemoryStorage();
  const storage = new GameStorage(disk);
  connectedRun(storage, { mode: 'endless' });
  connectedRun(storage, { floors: [floor('original', '@>')] });
  const good = storage.loadCheckpoint('sprint');
  assert.ok(good);
  const sprintKey = [...disk.data.keys()].find((key) => key.endsWith(':sprint'));
  assert.ok(sprintKey);
  for (const invalid of [
    '{',
    JSON.stringify({ ...good, mode: 'endless' }),
    JSON.stringify({ ...good, floorNumber: 2 }),
    JSON.stringify({ ...good, definition: { id: 'bad', map: ['???'] } }),
    JSON.stringify({ ...good, player: { ...good.player, hp: 'full' } }),
  ]) {
    disk.setItem(sprintKey, invalid);
    assert.equal(storage.loadCheckpoint('sprint'), null);
    assert.ok(storage.loadCheckpoint('endless'));
  }

  disk.setItem(sprintKey, JSON.stringify({ ...good, player: { ...good.player, heal: 'corrupt' } }));
  const safe = storage.loadCheckpoint('sprint');
  assert.ok(safe);
  assert.equal(typeof connectedRun(storage, { checkpoint: safe }).player.heal, 'function');

  const first = createSetStats();
  recordEncounter(first, 'q1', false, 1);
  const second = createSetStats();
  recordEncounter(second, 'q2', true, 2);
  assert.equal(storage.saveStats('first', first), true);
  assert.equal(storage.saveStats('second', second), true);
  assert.deepEqual(storage.loadStats('first'), first);
  assert.deepEqual(storage.loadStats('second'), second);
  const statsKey = [...disk.data.keys()].find((key) => key.includes(':stats:'));
  assert.ok(statsKey);
  disk.setItem(statsKey, JSON.stringify({ first: { ...first, progress: { q1: [1, 2, 0, 1] } }, second }));
  assert.deepEqual(storage.loadStats('first'), createSetStats());
  assert.deepEqual(storage.loadStats('second'), second);

  const deny = () => { throw new Error('Storage unavailable'); };
  for (const broken of [new GameStorage(null), new GameStorage({ getItem: deny, setItem: deny, removeItem: deny })]) {
    assert.equal(broken.loadCheckpoint('endless'), null);
    assert.equal(broken.saveCheckpoint('sprint', null), false);
    assert.equal(broken.saveStats('first', first), false);
    assert.deepEqual(broken.loadStats('first'), createSetStats());
  }
});
