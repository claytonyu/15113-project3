import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_DEFINITIONS, FLOOR_CLEAR_HEAL, PLAYER_START_HP, SPRINT_FLOORS, WEAPON_DEFINITIONS } from '../src/config.ts';
import { BOSS_FLOORS, NORMAL_FLOORS } from '../src/data/floors.ts';
import { wrongAnswerDamage } from '../src/gameplay/combat.ts';
import { Run, sprintFloorSequence, type AnswerOutcome } from '../src/gameplay/run.ts';
import { Enemy } from '../src/model/gameObjects.ts';
import type { FloorDefinition } from '../src/model/floor.ts';

// A draw at or above both weapon chances, so every correct answer is a plain hit
// and the starting armor (0% dodge) never dodges.
const HIT = Math.max(WEAPON_DEFINITIONS.starter_sword.missChance, WEAPON_DEFINITIONS.starter_sword.doubleChance);
const fixedRng = () => HIT;

/** A one-row floor using ENEMY_LEGEND characters ('s' small, 'M' three-hit medium, 'B' boss). */
function row(id: string, cells: string): FloorDefinition {
  const wall = '#'.repeat(cells.length + 2);
  return { id, map: [wall, `#${cells}#`, wall] };
}

function runOf(...floors: FloorDefinition[]): Run {
  return new Run({ rng: fixedRng, floors });
}

/** Walks right `steps` times, failing if anything other than a plain move happens. */
function walkRight(run: Run, steps: number): void {
  for (let i = 0; i < steps; i++) {
    assert.equal(run.move('right').type, 'moved');
  }
}

/** Bumps the exit to the right and answers correctly, clearing the floor. */
function clearExit(run: Run): AnswerOutcome {
  assert.equal(run.move('right').type, 'exit');
  return run.answer(true);
}

test('the sprint has SPRINT_FLOORS floors: normal floors in order, a boss floor last', () => {
  const floors = sprintFloorSequence(fixedRng);
  assert.equal(floors.length, SPRINT_FLOORS);
  floors.slice(0, -1).forEach((floor, i) => assert.equal(floor, NORMAL_FLOORS[i % NORMAL_FLOORS.length]));
  assert.ok(BOSS_FLOORS.includes(floors.at(-1)!));
});

test('a default run starts on floor 1 of the sprint, without review enemies', () => {
  const run = new Run({ rng: fixedRng });
  assert.equal(run.mode, 'sprint');
  assert.equal(run.floors.length, SPRINT_FLOORS);
  assert.equal(run.floorNumber, 1);
  assert.equal(run.floor.id, NORMAL_FLOORS[0]!.id);
  assert.equal(run.player.hp, PLAYER_START_HP);
  assert.equal(run.status, 'playing');
  assert.ok(run.floor.enemies.every((placed) => placed.role !== 'review'));
});

test('a fight continues after right and wrong answers until the enemy is defeated', () => {
  const run = runOf(row('f', '@M.>'));
  assert.equal(run.move('right').type, 'enemy');
  const hits = ENEMY_DEFINITIONS.medium_b.hits;

  const wrong = run.answer(false);
  assert.equal(wrong.kind === 'fight' && wrong.combat.hpLost, ENEMY_DEFINITIONS.medium_b.baseDamage);
  for (let i = 0; i < hits - 1; i++) {
    assert.equal(run.answer(true).kind, 'fight');
    assert.equal(run.pending?.kind, 'fight', 'the player cannot leave mid-fight');
    assert.throws(() => run.move('left'));
  }
  const last = run.answer(true);
  assert.ok(last.kind === 'fight' && last.combat.enemyDefeated);
  assert.equal(run.pending, null);
  assert.equal(run.floor.enemies.length, 0);
  walkRight(run, 2);
});

test('a fight ends in game over when HP reaches 0', () => {
  const run = runOf(row('f', '@B>'));
  run.move('right');
  const damage = wrongAnswerDamage(new Enemy(ENEMY_DEFINITIONS.boss), 1);
  const answersToLose = Math.ceil(PLAYER_START_HP / damage);
  for (let i = 0; i < answersToLose - 1; i++) {
    run.answer(false);
    assert.equal(run.status, 'playing');
  }
  const last = run.answer(false);
  assert.ok(last.kind === 'fight' && last.combat.playerDefeated);
  assert.equal(run.status, 'lost');
  assert.equal(run.player.hp, 0);
  assert.equal(run.pending, null);
  assert.throws(() => run.move('left'));
  assert.equal(run.summary.won, false);
});

test('a wrong door answer costs no HP, keeps the door locked, and lets the player walk away', () => {
  const run = runOf(row('d', '.@+.>'));
  assert.equal(run.move('right').type, 'door');
  assert.deepEqual(run.answer(false), { kind: 'door', correct: false, levelsGained: 0 });
  assert.equal(run.player.hp, PLAYER_START_HP);
  assert.equal(run.pending, null);
  assert.equal(run.move('left').type, 'moved');

  walkRight(run, 1);
  assert.equal(run.move('right').type, 'door');
  assert.equal(run.answer(true).kind, 'door');
  walkRight(run, 2);
});

test('the exit asks no question while main enemies remain', () => {
  const run = runOf(row('e', 's@>'));
  assert.deepEqual(run.move('right'), { type: 'exitLocked', mainEnemiesLeft: 1 });
  assert.equal(run.pending, null);
  run.move('left');
  run.answer(true);
  assert.equal(run.move('right').type, 'exit');
  assert.deepEqual(run.pending, { kind: 'exit' });
});

test('a wrong exit answer costs no HP and the player may retry', () => {
  const run = runOf(row('a', '@>'), row('b', '@>'));
  run.move('right');
  assert.deepEqual(run.answer(false), { kind: 'exit', correct: false, levelsGained: 0, healed: 0 });
  assert.equal(run.player.hp, PLAYER_START_HP);
  assert.equal(run.floorNumber, 1);
  assert.equal(run.pending, null);
  assert.equal(clearExit(run).kind, 'exit');
  assert.equal(run.floorNumber, 2);
});

test('clearing a floor heals FLOOR_CLEAR_HEAL and HP carries over to a fresh next floor', () => {
  const second = row('b', '@s>');
  const run = runOf(row('a', '@M>'), second);
  run.move('right');
  // Lose more HP than the heal restores, so the heal is not capped by max HP.
  const wrongs = FLOOR_CLEAR_HEAL + 1;
  for (let i = 0; i < wrongs; i++) {
    run.answer(false);
  }
  while (run.pending) {
    run.answer(true);
  }
  const hpBeforeExit = run.player.hp;
  assert.equal(hpBeforeExit, PLAYER_START_HP - wrongs * ENEMY_DEFINITIONS.medium_b.baseDamage);

  walkRight(run, 1);
  const outcome = clearExit(run);
  assert.ok(outcome.kind === 'exit' && outcome.correct);
  assert.equal(outcome.levelsGained, 0, 'test assumes no level-up heal');
  assert.equal(outcome.healed, FLOOR_CLEAR_HEAL);
  assert.equal(run.player.hp, hpBeforeExit + FLOOR_CLEAR_HEAL);

  assert.equal(run.floorNumber, 2);
  assert.equal(run.floor.id, 'b');
  assert.deepEqual(run.floor.player, run.floor.entrance);
  assert.equal(run.floor.enemies.length, 1);
  assert.equal(run.status, 'playing');
});

test('the heal never raises HP above max HP', () => {
  const run = runOf(row('a', '@>'), row('b', '@>'));
  const outcome = clearExit(run);
  assert.ok(outcome.kind === 'exit');
  assert.equal(outcome.healed, 0);
  assert.equal(run.player.hp, run.player.maxHp);
});

test('each floor is freshly parsed, so a repeated floor has its enemies back', () => {
  const same = row('same', '@s>');
  const run = runOf(same, same);
  run.move('right');
  run.answer(true);
  walkRight(run, 1);
  clearExit(run);
  assert.equal(run.floor.enemies.length, 1);
});

test('clearing the last floor wins the run', () => {
  const run = runOf(row('a', '@>'), row('boss', '@B>'));
  clearExit(run);
  run.move('right');
  while (run.pending) {
    run.answer(true);
  }
  walkRight(run, 1);
  clearExit(run);
  assert.equal(run.status, 'won');
  assert.equal(run.floorsCleared, 2);
  assert.equal(run.floorNumber, 2);
  assert.throws(() => run.move('right'));
  assert.equal(run.summary.won, true);
});

test('door and exit answers give XP and count for the streak', () => {
  const run = runOf(row('a', '@+>'));
  run.move('right');
  run.answer(true);
  assert.equal(run.player.streak, 1);
  assert.ok(run.player.xp > 0);
  walkRight(run, 1);
  run.move('right');
  run.answer(false);
  assert.equal(run.player.streak, 0);
});

test('the summary counts floors, answers and accuracy', () => {
  const run = runOf(row('a', '@s>'), row('b', '@>'));
  assert.equal(run.summary.accuracy, 0);
  run.move('right');
  run.answer(true);
  walkRight(run, 1);
  run.move('right');
  run.answer(false);
  clearExit(run);
  assert.deepEqual(run.summary, {
    mode: 'sprint',
    won: false,
    floorsCleared: 1,
    totalFloors: 2,
    questionsAnswered: 3,
    correctCount: 2,
    accuracy: 2 / 3,
    level: run.player.level,
  });
});

test('answering without a pending question throws', () => {
  const run = runOf(row('a', '@>'));
  assert.throws(() => run.answer(true));
});

test('the run session asks questions whose confirmed grade drives the run', () => {
  const run = runOf(row('a', '@s>'));
  run.move('right');
  const asked = run.session.next();
  run.session.submit(asked.question.answers[0]);
  const final = run.session.confirm();
  const outcome = run.answer(final.correct);
  assert.ok(outcome.kind === 'fight' && outcome.combat.enemyDefeated);
  assert.equal(run.session.answeredCount, run.questionsAnswered);
});
