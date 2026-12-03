/** Exercises procedural layout, reachability, and pacing across repeatable random draws. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FLOOR_QUESTION_BUDGET_CAP,
  FLOOR_QUESTION_GROWTH_INTERVAL,
  FLOOR_QUESTIONS_MAX,
  FLOOR_QUESTIONS_MIN,
  OPTIONAL_ROOMS_MAX,
  OPTIONAL_ROOMS_MIN,
} from '../src/config.ts';
import { ENEMY_LEGEND } from '../src/data/floors.ts';
import { generateFloor } from '../src/gameplay/floorGeneration.ts';
import { validateFloor } from '../src/gameplay/floorValidation.ts';
import { stepFrom } from '../src/gameplay/movement.ts';
import { parseFloor, tileAt, type Floor, type Position } from '../src/model/floor.ts';
import { seededRng } from './helpers/seededRng.ts';

const DIRECTIONS = ['up', 'down', 'left', 'right'] as const;
const SAMPLE_COUNT = 40;
const seeds = Array.from({ length: SAMPLE_COUNT }, (_, i) => i + 1);

/** Collapses open room interiors into single nodes so crossing a room in different ways is one route. */
function countRoutes(floor: Floor): number {
  const tileId = ({ x, y }: Position) => y * floor.width + x;
  const isFloor = (position: Position) => tileAt(floor, position) === 'floor';
  const neighbors = (position: Position) => DIRECTIONS.map((dir) => stepFrom(position, dir)).filter(isFloor);
  const roomTiles = new Set<number>();
  const positions: Position[] = [];
  for (let y = 0; y < floor.height; y++) {
    for (let x = 0; x < floor.width; x++) {
      if (isFloor({ x, y })) positions.push({ x, y });
      const square = [{ x, y }, { x: x + 1, y }, { x, y: y + 1 }, { x: x + 1, y: y + 1 }];
      if (square.every(isFloor)) square.forEach((tile) => roomTiles.add(tileId(tile)));
    }
  }

  const owner = new Map<number, number>();
  for (const position of positions) {
    const id = tileId(position);
    if (owner.has(id)) continue;
    owner.set(id, id);
    if (!roomTiles.has(id)) continue;
    const queue = [position];
    for (const current of queue) {
      for (const next of neighbors(current)) {
        const nextId = tileId(next);
        if (!roomTiles.has(nextId) || owner.has(nextId)) continue;
        owner.set(nextId, id);
        queue.push(next);
      }
    }
  }

  const graph = new Map<number, Set<number>>();
  const node = (position: Position) => owner.get(tileId(position))!;
  for (const position of positions) {
    const id = node(position);
    const edges = graph.get(id) ?? new Set();
    for (const next of neighbors(position)) {
      if (node(next) !== id) edges.add(node(next));
    }
    graph.set(id, edges);
  }
  const entrance = node(floor.entrance);
  const exit = node(floor.exit);
  assert.notEqual(entrance, exit, 'the entrance and exit should occupy different rooms');

  const visited = new Set<number>();
  let routes = 0;
  const visit = (id: number) => {
    if (id === exit) {
      routes += 1;
      return;
    }
    visited.add(id);
    for (const next of graph.get(id)!) {
      if (!visited.has(next) && routes <= 2) visit(next);
    }
    visited.delete(id);
  };
  visit(entrance);
  return routes;
}

/** Counts mandatory encounters assuming a single hit per correct answer and no wrong answers. */
function questionBudget(floor: Floor): number {
  // The only locked doors lead to optional rooms, so they do not count.
  return floor.enemies
    .filter(({ role }) => role === 'main')
    .reduce((questions, { enemy }) => questions + enemy.hits, 1);
}

test('generated floors are enclosed, reachable, and vary between one and two main routes', () => {
  const layouts = new Set<string>();
  const routeCounts = new Set<number>();
  const branchCounts = new Set<number>();
  for (const seed of seeds) {
    for (const isBossFloor of [false, true]) {
      const definition = generateFloor(1, isBossFloor, seededRng(seed));
      const floor = parseFloor(definition, ENEMY_LEGEND);
      const detail = `seed ${seed}, boss ${isBossFloor}`;
      assert.deepEqual(validateFloor(floor), [], detail);
      assert.equal(floor.isBossFloor, isBossFloor, detail);
      assert.ok(floor.tiles.some((row) => row.includes('void')), detail);
      assert.ok(floor.doors.length >= OPTIONAL_ROOMS_MIN && floor.doors.length <= OPTIONAL_ROOMS_MAX, detail);
      assert.ok(floor.enemies.some(({ role }) => role === 'optional'), detail);
      const tilesWithClosedDoors = floor.tiles.map((row) => [...row]);
      for (const { position: { x, y } } of floor.doors) tilesWithClosedDoors[y]![x] = 'wall';
      assert.deepEqual(validateFloor({ ...floor, tiles: tilesWithClosedDoors, doors: [] }), [], detail);
      if (isBossFloor) {
        assert.deepEqual(floor.enemies.filter(({ role }) => role === 'main').map(({ enemy }) => enemy.tier), ['boss']);
      }
      layouts.add(floor.tiles.map((row) => row.join(',')).join('\n'));
      routeCounts.add(countRoutes(floor));
      branchCounts.add(floor.doors.length);
    }
  }
  assert.ok(layouts.size > 2, 'changing the RNG varies the layout itself');
  assert.deepEqual([...routeCounts].sort(), [1, 2]);
  assert.ok(branchCounts.size > 1, 'the number of optional rooms varies');
});

test('procedural floor generation is reproducible with injected random draws', () => {
  assert.deepEqual(generateFloor(3, false, seededRng(42)), generateFloor(3, false, seededRng(42)));
  for (const rng of [() => 0, () => 0.9999]) {
    for (const isBossFloor of [false, true]) {
      assert.deepEqual(validateFloor(parseFloor(generateFloor(1, isBossFloor, rng), ENEMY_LEGEND)), []);
    }
  }
});

test('the question budget grows with depth and stops at the normal-floor cap', () => {
  const deepFloor = FLOOR_QUESTION_GROWTH_INTERVAL * FLOOR_QUESTION_BUDGET_CAP + 1;
  let earlyTotal = 0;
  let deepTotal = 0;
  for (const seed of seeds) {
    const earlyBudget = questionBudget(parseFloor(generateFloor(1, false, seededRng(seed)), ENEMY_LEGEND));
    const lateBudget = questionBudget(parseFloor(generateFloor(deepFloor, false, seededRng(seed)), ENEMY_LEGEND));
    assert.ok(lateBudget <= FLOOR_QUESTION_BUDGET_CAP, `seed ${seed}: ${lateBudget} questions`);
    earlyTotal += earlyBudget;
    deepTotal += lateBudget;
  }
  const earlyAverage = earlyTotal / SAMPLE_COUNT;
  assert.ok(earlyAverage >= FLOOR_QUESTIONS_MIN && earlyAverage <= FLOOR_QUESTIONS_MAX, `average: ${earlyAverage}`);
  assert.ok(deepTotal > earlyTotal, 'deeper floors require more correct answers on average');
});
