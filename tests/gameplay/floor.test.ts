import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_DEFINITIONS } from '../../src/config.ts';
import { Enemy } from '../../src/model/gameObjects.ts';
import { parseFloor, tileAt, type EnemyLegend } from '../../src/model/floor.ts';

const legend: EnemyLegend = {
  s: { definition: ENEMY_DEFINITIONS.small, role: 'main' },
  o: { definition: ENEMY_DEFINITIONS.small, role: 'optional' },
  r: { definition: ENEMY_DEFINITIONS.small, role: 'review' },
  B: { definition: ENEMY_DEFINITIONS.boss, role: 'main' },
};

const map = [
  '#######',
  '#@.s.>#',
  '#+o.r#',
  '######',
];

test('parseFloor reads tiles, pads short rows with void, and puts markers on floor tiles', () => {
  const floor = parseFloor({ id: 't', map }, legend);
  assert.equal(floor.width, 7);
  assert.equal(floor.height, 4);
  assert.ok(floor.tiles.every((row) => row.length === 7));
  assert.equal(tileAt(floor, { x: 0, y: 0 }), 'wall');
  assert.equal(tileAt(floor, { x: 6, y: 2 }), 'void');
  for (const p of [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 1, y: 2 }, { x: 3, y: 1 }]) {
    assert.equal(tileAt(floor, p), 'floor');
  }
});

test('tileAt treats positions outside the grid as void', () => {
  const floor = parseFloor({ id: 't', map }, legend);
  assert.equal(tileAt(floor, { x: -1, y: 0 }), 'void');
  assert.equal(tileAt(floor, { x: 0, y: 99 }), 'void');
});

test('parseFloor places the player at the entrance and finds the exit and doors', () => {
  const floor = parseFloor({ id: 't', map }, legend);
  assert.deepEqual(floor.entrance, { x: 1, y: 1 });
  assert.deepEqual(floor.player, { x: 1, y: 1 });
  assert.notEqual(floor.player, floor.entrance, 'moving the player must not move the entrance');
  assert.deepEqual(floor.exit, { x: 5, y: 1 });
  assert.deepEqual(floor.doors, [{ position: { x: 1, y: 2 }, open: false }]);
});

test('parseFloor creates Enemy instances with roles from the legend', () => {
  const floor = parseFloor({ id: 't', map }, legend);
  assert.deepEqual(
    floor.enemies.map((e) => [e.role, e.position]),
    [
      ['main', { x: 3, y: 1 }],
      ['optional', { x: 2, y: 2 }],
      ['review', { x: 4, y: 2 }],
    ],
  );
  for (const placed of floor.enemies) {
    assert.ok(placed.enemy instanceof Enemy);
    assert.equal(placed.enemy.hitsRemaining, ENEMY_DEFINITIONS.small.hits);
  }
});

test('each parse makes fresh enemies, so a floor can be replayed', () => {
  const first = parseFloor({ id: 't', map }, legend);
  const second = parseFloor({ id: 't', map }, legend);
  first.enemies[0]!.enemy.hitsRemaining = 0;
  assert.equal(second.enemies[0]!.enemy.hitsRemaining, ENEMY_DEFINITIONS.small.hits);
});

test('review enemies can be left out; their tile stays plain floor', () => {
  const floor = parseFloor({ id: 't', map }, legend, { includeReviewEnemies: false });
  assert.deepEqual(floor.enemies.map((e) => e.role), ['main', 'optional']);
  assert.equal(tileAt(floor, { x: 4, y: 2 }), 'floor');
});

test('a floor is a boss floor only if it has a boss-tier enemy', () => {
  assert.equal(parseFloor({ id: 't', map }, legend).isBossFloor, false);
  assert.equal(parseFloor({ id: 'b', map: ['#####', '#@B>#', '#####'] }, legend).isBossFloor, true);
});

test('parseFloor rejects unknown characters and a missing or repeated entrance or exit', () => {
  assert.throws(() => parseFloor({ id: 'x', map: ['#@?>#'] }, legend), /unknown map character '\?'/);
  assert.throws(() => parseFloor({ id: 'x', map: ['#..>#'] }, legend), /entrance/);
  assert.throws(() => parseFloor({ id: 'x', map: ['#@@>#'] }, legend), /entrance/);
  assert.throws(() => parseFloor({ id: 'x', map: ['#@..#'] }, legend), /exit/);
  assert.throws(() => parseFloor({ id: 'x', map: ['#@>>#'] }, legend), /exit/);
});
