/** Coverage for the debug controls through the headless game run. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_FLOOR_INTERVAL,
  FLOOR_CLEAR_HEAL,
  FLOOR_QUESTION_BUDGET_CAP,
  FLOOR_QUESTION_GROWTH_INTERVAL,
  FLOOR_QUESTIONS_MIN,
  STREAK_SHIELD_THRESHOLD,
  XP_PER_CORRECT_ANSWER,
} from '../../src/config.ts';
import { wrongAnswerDamage } from '../../src/gameplay/combat.ts';
import { Run } from '../../src/gameplay/run.ts';
import type { FloorDefinition } from '../../src/model/floor.ts';
import { Armor } from '../../src/model/gameObjects.ts';
import { seededRng } from '../helpers/seededRng.ts';

/** Builds a deterministic floor with one walkable row. */
function floor(id: string, tiles: string): FloorDefinition {
  const wall = '#'.repeat(tiles.length + 2);
  return { id, map: [wall, `#${tiles}#`, wall] };
}

test('debug actions are gated by mode, run status, and pending questions', () => {
  const normal = new Run({ floors: [floor('first', '@M>'), floor('second', '@>')] });
  assert.equal(normal.move('right').type, 'enemy');
  assert.ok(normal.debugFloorBlock(1));
  assert.equal(normal.debugMoveFloor(1), false);
  assert.equal(normal.debugAnswer(true), null);
  assert.equal(normal.floorNumber, 1);
  assert.equal(normal.questionsAnswered, 0);
  assert.equal(normal.pending?.kind, 'fight');

  const debug = new Run({ debug: true, floors: [floor('first', '@+>'), floor('second', '@>')] });
  assert.equal(debug.debugAnswer(true), null);
  assert.equal(debug.move('right').type, 'door');
  debug.end();
  assert.ok(debug.debugFloorBlock(1));
  assert.equal(debug.debugMoveFloor(1), false);
  assert.equal(debug.debugAnswer(false), null);
});

test('simulating door and exit answers applies their usual effects without adding learning encounters', () => {
  const run = new Run({ debug: true, floors: [floor('first', '@+>'), floor('second', '@>')] });
  const hp = run.player.hp;

  assert.equal(run.move('right').type, 'door');
  const question = run.session.next();
  run.session.submit(question.question.answers[0]);
  assert.deepEqual(run.debugAnswer(false), { kind: 'door', correct: false, levelsGained: 0 });
  assert.equal(run.session.current, null);
  assert.equal(run.session.pendingResult, null);
  assert.equal(run.floor.doors[0]?.open, false);
  assert.equal(run.player.hp, hp);

  assert.equal(run.move('right').type, 'door');
  assert.equal(run.debugAnswer(true)?.kind, 'door');
  assert.equal(run.floor.doors[0]?.open, true);
  assert.equal(run.move('right').type, 'moved');

  assert.equal(run.move('right').type, 'exit');
  assert.deepEqual(run.debugAnswer(false), { kind: 'exit', correct: false, levelsGained: 0, healed: 0 });
  assert.equal(run.floorNumber, 1);
  assert.equal(run.summary.floorsCleared, 0);
  assert.equal(run.player.hp, hp);

  assert.equal(run.move('right').type, 'exit');
  assert.equal(run.debugAnswer(true)?.kind, 'exit');
  assert.equal(run.floorNumber, 2);
  assert.equal(run.summary.floorsCleared, 1);
  assert.equal(run.summary.questionsAnswered, 4);
  assert.equal(run.summary.correctCount, 2);
  assert.equal(run.session.stats.encounterCount, 0);
});

test('debug sprint stops at floor one and the final boss, and skipping never clears a floor', () => {
  const run = new Run({ debug: true, floors: [floor('first', '@s>'), floor('last', '@B>')] });
  run.player.loseHp(3);
  const hp = run.player.hp;
  assert.match(run.debugFloorBlock(-1) ?? '', /first|floor 1/i);
  assert.equal(run.debugMoveFloor(-1), false);
  assert.equal(run.debugFloorBlock(1), null);
  assert.equal(run.debugMoveFloor(1), true);
  assert.equal(run.floorNumber, 2);
  assert.equal(run.floor.isBossFloor, true);
  assert.equal(run.status, 'playing');
  assert.match(run.debugFloorBlock(1) ?? '', /boss|last|final/i);
  assert.equal(run.debugMoveFloor(1), false);
  assert.equal(run.debugMoveFloor(-1), true);
  assert.equal(run.floorNumber, 1);
  assert.equal(run.floor.enemies.length, 1, 'the skipped enemy remains');
  assert.equal(run.summary.floorsCleared, 0);
  assert.equal(run.questionsAnswered, 0);
  assert.equal(run.player.xp, 0);
  assert.equal(run.player.hp, hp);
});

test('endless debug skips generate using destination depth and reuse generated floors', () => {
  const random = seededRng(12);
  let draws = 0;
  const run = new Run({
    debug: true,
    mode: 'endless',
    rng: () => {
      draws++;
      return random();
    },
  });
  const first = run.floor;
  const initialDraws = draws;
  for (let number = 2; number <= BOSS_FLOOR_INTERVAL; number++) {
    assert.equal(run.debugMoveFloor(1), true);
    assert.equal(run.floorNumber, number);
  }
  assert.ok(draws > initialDraws);
  const boss = run.floor;
  assert.ok(boss.isBossFloor);
  assert.equal(run.debugFloorBlock(1), null);
  assert.equal(run.debugMoveFloor(1), true);
  const belowBoss = run.floor;
  const budget = belowBoss.enemies
    .filter((placed) => placed.role === 'main')
    .reduce((questions, placed) => questions + placed.enemy.hitsRemaining, 1);
  assert.ok(budget >= Math.min(FLOOR_QUESTION_BUDGET_CAP,
    FLOOR_QUESTIONS_MIN + Math.floor(BOSS_FLOOR_INTERVAL / FLOOR_QUESTION_GROWTH_INTERVAL)));
  assert.equal(run.summary.floorsCleared, 0);

  const generatedDraws = draws;
  assert.equal(run.debugMoveFloor(-1), true);
  assert.equal(run.floor, boss);
  assert.equal(run.debugMoveFloor(1), true);
  assert.equal(run.floor, belowBoss);
  for (let number = BOSS_FLOOR_INTERVAL + 1; number > 1; number--) {
    assert.equal(run.debugMoveFloor(-1), true);
  }
  assert.equal(run.floor, first);
  assert.equal(draws, generatedDraws, 'revisits do not roll a new layout');
});

test('debug navigation restores the old position, doors, enemy health, and fight', () => {
  const run = new Run({
    debug: true,
    rng: () => 0.5,
    floors: [floor('first', '@+s.M>'), floor('second', '@.>')],
  });
  assert.equal(run.move('right').type, 'door');
  const doorQuestion = run.session.next();
  run.session.submit(doorQuestion.question.answers[0]);
  run.answer(run.session.confirm().correct);
  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'enemy');
  assert.equal(run.debugAnswer(true)?.kind, 'fight');
  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'moved');
  assert.equal(run.move('right').type, 'enemy');
  assert.equal(run.debugAnswer(false)?.kind, 'fight');
  assert.equal(run.debugAnswer(true)?.kind, 'fight');
  const position = { ...run.floor.player };
  const fight = run.pending;
  assert.ok(fight?.kind === 'fight');
  const remaining = fight.target.enemy.hitsRemaining;
  const hp = run.player.hp;
  const xp = run.player.xp;
  const question = run.session.next();
  run.session.submit(question.question.answers[0]);

  assert.equal(run.debugMoveFloor(-1), false, 'a blocked arrow keeps the open reveal');
  assert.ok(run.session.pendingResult);
  assert.equal(run.debugMoveFloor(1), true);
  assert.deepEqual(run.floor.player, run.floor.entrance);
  assert.equal(run.pending, null);
  assert.equal(run.session.current, null);
  assert.equal(run.session.pendingResult, null);
  assert.equal(run.debugMoveFloor(-1), true);
  assert.deepEqual(run.floor.player, position);
  assert.equal(run.floor.doors[0]?.open, true);
  assert.deepEqual(run.floor.enemies, [fight.target]);
  assert.equal(run.floor.enemies[0]?.enemy.hitsRemaining, remaining);
  assert.deepEqual(run.pending, fight);
  assert.equal(run.session.stats.encounterCount, 1);
  assert.equal(run.player.hp, hp);
  assert.equal(run.player.xp, xp);
  assert.doesNotThrow(() => run.session.next(), 'the restored fight can ask another question');
});

test('simulated answers exercise normal weapon, armor, and streak shield behavior', () => {
  let draws: number[] = [];
  const run = new Run({
    debug: true,
    rng: () => draws.shift() ?? 0.5,
    floors: [floor('first', '@B>')],
  });
  assert.equal(run.move('right').type, 'enemy');
  const question = run.session.next();
  run.session.submit(question.question.answers[0]);

  draws = [0];
  const miss = run.debugAnswer(true);
  assert.ok(miss?.kind === 'fight');
  assert.equal(miss.combat.roll, 'miss');
  assert.equal(miss.combat.damageDealt, 0);
  assert.equal(run.player.xp, XP_PER_CORRECT_ANSWER);
  assert.equal(run.session.pendingResult, null);

  draws = [0.5, 0];
  const double = run.debugAnswer(true);
  assert.ok(double?.kind === 'fight');
  assert.equal(double.combat.roll, 'double');
  assert.equal(double.combat.damageDealt, 2 * run.player.weapon.damage);

  const enemy = double.target.enemy;
  const hp = run.player.hp;
  const hit = run.debugAnswer(false);
  assert.ok(hit?.kind === 'fight');
  assert.equal(run.player.hp, hp - wrongAnswerDamage(enemy, run.floorNumber));

  run.player.armor = new Armor({ id: 'test', name: 'Test armor', dodgeChance: 0.25 });
  draws = [0];
  const dodge = run.debugAnswer(false);
  assert.ok(dodge?.kind === 'fight' && dodge.combat.dodged);
  const beforeShield = run.player.hp;

  run.player.streak = STREAK_SHIELD_THRESHOLD;
  const shield = run.debugAnswer(false);
  assert.ok(shield?.kind === 'fight' && shield.combat.shieldUsed);
  assert.equal(run.player.hp, beforeShield);
  assert.equal(run.player.streak, 0);
  assert.equal(run.summary.questionsAnswered, 5);
  assert.equal(run.summary.correctCount, 2);
  assert.equal(run.session.stats.encounterCount, 0);
});

test('clearing a debug floor advances to its cached successor and only awards one clear', () => {
  const run = new Run({
    debug: true,
    floors: [floor('first', '@>'), floor('second', '@.>'), floor('last', '@>')],
  });
  assert.equal(run.debugMoveFloor(1), true);
  assert.equal(run.move('right').type, 'moved');
  const second = run.floor;
  assert.equal(run.debugMoveFloor(-1), true);
  run.player.loseHp(FLOOR_CLEAR_HEAL);
  assert.equal(run.move('right').type, 'exit');
  const clear = run.answer(true);
  assert.ok(clear.kind === 'exit');
  assert.equal(clear.healed, FLOOR_CLEAR_HEAL);
  assert.equal(run.summary.floorsCleared, 1);
  assert.equal(run.floor, second);
  assert.notDeepEqual(run.floor.player, run.floor.entrance);

  assert.equal(run.debugMoveFloor(-1), true);
  run.player.loseHp(FLOOR_CLEAR_HEAL);
  assert.equal(run.move('right').type, 'exit');
  const revisit = run.answer(true);
  assert.ok(revisit.kind === 'exit');
  assert.equal(revisit.healed, 0);
  assert.equal(run.summary.floorsCleared, 1);
  assert.equal(run.floor, second);
});
