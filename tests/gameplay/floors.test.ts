import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ENEMY_DEFINITIONS,
  FLOOR_HEIGHT_TILES,
  FLOOR_QUESTIONS_MAX,
  FLOOR_QUESTIONS_MIN,
  FLOOR_WIDTH_TILES,
} from '../../src/config.ts';
import { BOSS_FLOORS, ENEMY_LEGEND, NORMAL_FLOORS } from '../../src/data/floors.ts';
import { validateFloor } from '../../src/gameplay/floorValidation.ts';
import { parseFloor, type EnemyLegend } from '../../src/model/floor.ts';

const allFloors = [...NORMAL_FLOORS, ...BOSS_FLOORS];

test('there are at least 3 normal floors and 1 boss floor, with unique ids', () => {
  assert.ok(NORMAL_FLOORS.length >= 3);
  assert.ok(BOSS_FLOORS.length >= 1);
  const ids = allFloors.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
});

for (const definition of allFloors) {
  test(`${definition.id} parses and is valid (size, placements, reachable exit and main enemies)`, () => {
    const floor = parseFloor(definition, ENEMY_LEGEND);
    assert.deepEqual(validateFloor(floor), []);
    assert.ok(floor.width <= FLOOR_WIDTH_TILES && floor.height <= FLOOR_HEIGHT_TILES);
  });

  test(`${definition.id} stays valid without its review enemies`, () => {
    assert.deepEqual(validateFloor(parseFloor(definition, ENEMY_LEGEND, { includeReviewEnemies: false })), []);
  });
}

for (const definition of NORMAL_FLOORS) {
  test(`${definition.id} is a normal floor with a door, optional enemies and a review placement`, () => {
    const floor = parseFloor(definition, ENEMY_LEGEND);
    assert.equal(floor.isBossFloor, false);
    assert.ok(floor.doors.length >= 1);
    assert.ok(floor.enemies.some((e) => e.role === 'optional'));
    assert.ok(floor.enemies.some((e) => e.role === 'review'));
  });

  test(`${definition.id} needs FLOOR_QUESTIONS_MIN to FLOOR_QUESTIONS_MAX questions to clear`, () => {
    const floor = parseFloor(definition, ENEMY_LEGEND);
    // Main enemy hits plus one question at the exit.
    const questions = floor.enemies.filter((e) => e.role === 'main').reduce((sum, e) => sum + e.enemy.hits, 1);
    assert.ok(questions >= FLOOR_QUESTIONS_MIN && questions <= FLOOR_QUESTIONS_MAX, `${questions} questions`);
  });
}

for (const definition of BOSS_FLOORS) {
  test(`${definition.id} is a boss floor with a main boss`, () => {
    const floor = parseFloor(definition, ENEMY_LEGEND);
    assert.equal(floor.isBossFloor, true);
    assert.ok(floor.enemies.some((e) => e.role === 'main' && e.enemy.tier === 'boss'));
  });
}

const legend: EnemyLegend = {
  s: { definition: ENEMY_DEFINITIONS.small, role: 'main' },
  o: { definition: ENEMY_DEFINITIONS.small, role: 'optional' },
};

function problemsIn(...map: string[]): string[] {
  return validateFloor(parseFloor({ id: 'bad', map }, legend));
}

test('validateFloor accepts a simple closed floor', () => {
  assert.deepEqual(problemsIn('######', '#@s.>#', '######'), []);
});

test('validateFloor reports an unreachable exit', () => {
  assert.ok(problemsIn('######', '#@.#>#', '######').some((p) => p.includes('exit is not reachable')));
});

test('validateFloor reports an unreachable main enemy', () => {
  assert.ok(problemsIn('#######', '#@.>#s#', '#######').some((p) => p.includes('main small')));
});

test('validateFloor rejects an optional enemy on the only path', () => {
  assert.ok(problemsIn('######', '#@o.>#', '######').some((p) => p.includes('exit is not reachable')));
});

test('validateFloor treats doors as passable', () => {
  assert.deepEqual(problemsIn('######', '#@+.>#', '######'), []);
});

test('validateFloor reports floor tiles that touch void or the edge', () => {
  assert.ok(problemsIn('#@.>#').some((p) => p.includes('touches void')));
  assert.ok(problemsIn('######', '#@. >#', '######').some((p) => p.includes('touches void')));
});

test('validateFloor reports floors larger than the size bound', () => {
  const wide = '#'.repeat(FLOOR_WIDTH_TILES + 1);
  const middle = `#@>${'.'.repeat(FLOOR_WIDTH_TILES - 4)}#`;
  assert.ok(problemsIn(wide, middle, wide).some((p) => p.includes('exceeds')));
});
