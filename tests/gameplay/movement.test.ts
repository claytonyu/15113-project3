import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_DEFINITIONS } from '../../src/config.ts';
import { parseFloor, type EnemyLegend } from '../../src/model/floor.ts';
import {
  countMainEnemiesLeft,
  defeatEnemy,
  isFloorClear,
  movePlayer,
  stepFrom,
  unlockDoor,
} from '../../src/gameplay/movement.ts';

const legend: EnemyLegend = {
  s: { definition: ENEMY_DEFINITIONS.small, role: 'main' },
  m: { definition: ENEMY_DEFINITIONS.medium_a, role: 'main' },
  o: { definition: ENEMY_DEFINITIONS.small, role: 'optional' },
  r: { definition: ENEMY_DEFINITIONS.small, role: 'review' },
};

/** Builds a floor from rows; the player starts at '@'. */
function floorOf(...map: string[]) {
  return parseFloor({ id: 'test', map }, legend);
}

test('stepFrom moves one tile; up is toward row 0', () => {
  const from = { x: 3, y: 3 };
  assert.deepEqual(stepFrom(from, 'up'), { x: 3, y: 2 });
  assert.deepEqual(stepFrom(from, 'down'), { x: 3, y: 4 });
  assert.deepEqual(stepFrom(from, 'left'), { x: 2, y: 3 });
  assert.deepEqual(stepFrom(from, 'right'), { x: 4, y: 3 });
});

test('moving onto floor moves the player', () => {
  const floor = floorOf('#####', '#@.>#', '#####');
  assert.deepEqual(movePlayer(floor, 'right'), { type: 'moved', to: { x: 2, y: 1 } });
  assert.deepEqual(floor.player, { x: 2, y: 1 });
});

test('walls, void and the map edge block without moving', () => {
  const floor = floorOf('#####', '#@.>#', '#####');
  assert.deepEqual(movePlayer(floor, 'up'), { type: 'blocked' });
  assert.deepEqual(movePlayer(floor, 'left'), { type: 'blocked' });
  assert.deepEqual(floor.player, { x: 1, y: 1 });

  const edge = floorOf('@.>');
  assert.deepEqual(movePlayer(edge, 'left'), { type: 'blocked' });
  assert.deepEqual(movePlayer(edge, 'up'), { type: 'blocked' });

  const withVoid = floorOf('@ >');
  assert.deepEqual(movePlayer(withVoid, 'right'), { type: 'blocked' });
});

test('bumping an enemy reports it and keeps the player in place until it is defeated', () => {
  const floor = floorOf('######', '#@s.>#', '######');
  const result = movePlayer(floor, 'right');
  assert.equal(result.type, 'enemy');
  assert.ok(result.type === 'enemy' && result.enemy === floor.enemies[0]);
  assert.deepEqual(floor.player, { x: 1, y: 1 });

  if (result.type === 'enemy') defeatEnemy(floor, result.enemy);
  assert.equal(floor.enemies.length, 0);
  assert.deepEqual(movePlayer(floor, 'right'), { type: 'moved', to: { x: 2, y: 1 } });
});

test('defeatEnemy only removes that enemy and ignores one already gone', () => {
  const floor = floorOf('#######', '#@so.>#', '#######');
  const [main, optional] = floor.enemies;
  defeatEnemy(floor, main!);
  defeatEnemy(floor, main!);
  assert.deepEqual(floor.enemies, [optional]);
});

test('a locked door blocks and reports itself; once unlocked it stays open', () => {
  const floor = floorOf('#####', '#@+>#', '#####');
  const result = movePlayer(floor, 'right');
  assert.equal(result.type, 'door');
  assert.deepEqual(floor.player, { x: 1, y: 1 });

  if (result.type === 'door') unlockDoor(result.door);
  assert.deepEqual(movePlayer(floor, 'right'), { type: 'moved', to: { x: 2, y: 1 } });
  assert.deepEqual(movePlayer(floor, 'left'), { type: 'moved', to: { x: 1, y: 1 } });
  assert.deepEqual(movePlayer(floor, 'right'), { type: 'moved', to: { x: 2, y: 1 } });
  assert.equal(floor.doors[0]!.open, true);
});

test('the exit is locked while main enemies remain, and reports how many', () => {
  const floor = floorOf('#####', '#s.m#', '#.@>#', '#####');
  assert.deepEqual(movePlayer(floor, 'right'), { type: 'exitLocked', mainEnemiesLeft: 2 });
  assert.deepEqual(floor.player, { x: 2, y: 2 });

  defeatEnemy(floor, floor.enemies[0]!);
  assert.deepEqual(movePlayer(floor, 'right'), { type: 'exitLocked', mainEnemiesLeft: 1 });

  defeatEnemy(floor, floor.enemies[0]!);
  assert.deepEqual(movePlayer(floor, 'right'), { type: 'exit' });
  assert.deepEqual(floor.player, { x: 2, y: 2 }, 'the exit is bumped, not stepped on');
});

test('optional and review enemies never lock the exit', () => {
  const floor = floorOf('#####', '#o.r#', '#.@>#', '#####');
  assert.equal(isFloorClear(floor), true);
  assert.equal(countMainEnemiesLeft(floor), 0);
  assert.deepEqual(movePlayer(floor, 'right'), { type: 'exit' });
});

test('isFloorClear turns true when the last main enemy is defeated', () => {
  const floor = floorOf('######', '#@so>#', '######');
  assert.equal(isFloorClear(floor), false);
  assert.equal(countMainEnemiesLeft(floor), 1);
  defeatEnemy(floor, floor.enemies.find((e) => e.role === 'main')!);
  assert.equal(isFloorClear(floor), true);
});

test('the entrance is walkable floor', () => {
  const floor = floorOf('#####', '#@.>#', '#####');
  movePlayer(floor, 'right');
  assert.deepEqual(movePlayer(floor, 'left'), { type: 'moved', to: { x: 1, y: 1 } });
});
