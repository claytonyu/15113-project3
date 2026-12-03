/** Regression checks for the skin used by the main game. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ENEMY_DEFINITIONS, STREAK_SHIELD_THRESHOLD } from '../../src/config.ts';
import { ENEMY_LEGEND } from '../../src/data/floors.ts';
import { Run } from '../../src/gameplay/run.ts';
import { parseFloor } from '../../src/model/floor.ts';
import { art, enemyArt } from '../../src/ui/skin/assets.ts';
import { outcomeCue } from '../../src/ui/skin/cues.ts';
import { terrainArt } from '../../src/ui/skin/terrain.ts';

const room = {
  id: 'skin-test',
  map: ['#######', '#@m...#', '#....>#', '#######'],
};

test('the four room corners turn into the adjoining wall edges', () => {
  const floor = parseFloor(room, ENEMY_LEGEND);
  const edge = (x: number, y: number) => terrainArt(floor, { x, y });
  assert.deepEqual([edge(0, 0), edge(1, 0), edge(6, 0)], ['northWest', 'north', 'northEast']);
  assert.deepEqual([edge(0, 1), edge(6, 1)], ['west', 'east']);
  assert.deepEqual([edge(0, 3), edge(1, 3), edge(6, 3)], ['southWest', 'south', 'southEast']);
  assert.match(art.southWest, /tile_0025\.png$/);
});

test('enemy and review sprites resolve to distinct local pixel art', () => {
  const sprites = Object.values(ENEMY_DEFINITIONS).map(({ sprite }) => {
    assert.ok(Object.hasOwn(enemyArt, sprite), `missing artwork for ${sprite}`);
    return enemyArt[sprite as keyof typeof enemyArt];
  });
  sprites.push(enemyArt.wisp);
  assert.equal(new Set(sprites).size, sprites.length);
  for (const sprite of sprites) {
    const png = readFileSync(new URL(sprite));
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), 16);
    assert.equal(png.readUInt32BE(20), 16);
  }
});

test('the same fight gives distinct cues for a guard, damage, and a hit', () => {
  const run = new Run({ floors: [room], rng: () => 0.45 });
  run.player.streak = STREAK_SHIELD_THRESHOLD;
  assert.equal(run.move('right').type, 'enemy');
  assert.equal(outcomeCue(run.answer(false)), 'guard');
  assert.equal(outcomeCue(run.answer(false)), 'hurt');
  assert.equal(outcomeCue(run.answer(true)), 'hit');
});
