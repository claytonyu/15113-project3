/** Exercises procedural layout, reachability, and pacing across repeatable random draws. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CHESTS_PER_FLOOR_MAX,
  CHESTS_PER_FLOOR_MIN,
  FLOOR_HEIGHT_GROWTH_TILES,
  FLOOR_HEIGHT_TILES,
  FLOOR_MAIN_ROOMS_MAX,
  FLOOR_MAIN_ROOMS_MIN,
  FLOOR_QUESTION_BUDGET_CAP,
  FLOOR_QUESTION_GROWTH_INTERVAL,
  FLOOR_QUESTIONS_MAX,
  FLOOR_QUESTIONS_MIN,
  FLOOR_ROOM_COLUMN_TILES,
  FLOOR_ROOM_GROWTH_INTERVAL,
  FLOOR_START_HEIGHT_TILES,
  FLOOR_WIDTH_TILES,
  OPTIONAL_ROOMS_MAX,
  OPTIONAL_ROOMS_MIN,
} from '../../src/config.ts';
import { ENEMY_LEGEND } from '../../src/data/floors.ts';
import { generateFloor } from '../../src/gameplay/floorGeneration.ts';
import { validateFloor } from '../../src/gameplay/floorValidation.ts';
import { carveFloorLayout, roomCenterY } from '../../src/gameplay/floorLayout.ts';
import { stepFrom } from '../../src/gameplay/movement.ts';
import { parseFloor, tileAt, type Floor, type Position } from '../../src/model/floor.ts';
import { seededRng } from '../helpers/seededRng.ts';

const DIRECTIONS = ['up', 'down', 'left', 'right'] as const;
const SAMPLE_COUNT = 100;
const seeds = Array.from({ length: SAMPLE_COUNT }, (_, i) => i + 1);
const firstExpandedFloor = FLOOR_ROOM_GROWTH_INTERVAL + 1;
const firstLargestFloor = (FLOOR_MAIN_ROOMS_MAX - FLOOR_MAIN_ROOMS_MIN) * FLOOR_ROOM_GROWTH_INTERVAL + 1;
const testedDepths = [1, firstExpandedFloor, firstLargestFloor, Number.MAX_SAFE_INTEGER];

function tileId(floor: Floor, { x, y }: Position): number {
  return y * floor.width + x;
}

/** Collapses open room interiors so crossing a room in different ways is one route. */
function roomGraph(floor: Floor): { graph: Map<number, Set<number>>; nodeAt: (position: Position) => number } {
  const idOf = (position: Position) => tileId(floor, position);
  const isFloor = (position: Position) => tileAt(floor, position) === 'floor';
  const neighbors = (position: Position) => DIRECTIONS.map((dir) => stepFrom(position, dir)).filter(isFloor);
  const roomTiles = new Set<number>();
  const positions: Position[] = [];
  for (let y = 0; y < floor.height; y++) {
    for (let x = 0; x < floor.width; x++) {
      if (isFloor({ x, y })) positions.push({ x, y });
      const square = [{ x, y }, { x: x + 1, y }, { x, y: y + 1 }, { x: x + 1, y: y + 1 }];
      if (square.every(isFloor)) square.forEach((tile) => roomTiles.add(idOf(tile)));
    }
  }

  const owner = new Map<number, number>();
  for (const position of positions) {
    const id = idOf(position);
    if (owner.has(id)) continue;
    owner.set(id, id);
    if (!roomTiles.has(id)) continue;
    const queue = [position];
    for (const current of queue) {
      for (const next of neighbors(current)) {
        const nextId = idOf(next);
        if (!roomTiles.has(nextId) || owner.has(nextId)) continue;
        owner.set(nextId, id);
        queue.push(next);
      }
    }
  }

  const graph = new Map<number, Set<number>>();
  const nodeAt = (position: Position) => owner.get(idOf(position))!;
  for (const position of positions) {
    const id = nodeAt(position);
    const edges = graph.get(id) ?? new Set();
    for (const next of neighbors(position)) {
      if (nodeAt(next) !== id) edges.add(nodeAt(next));
    }
    graph.set(id, edges);
  }
  return { graph, nodeAt };
}

/** Finds walking distances while selected objects remain in the way. */
function walkingDistances(floor: Floor, blockers: Position[]): Map<number, number> {
  const queue = [floor.entrance];
  const idOf = (position: Position) => tileId(floor, position);
  const distances = new Map([[idOf(floor.entrance), 0]]);
  const blocked = new Set(blockers.map(idOf));
  for (const current of queue) {
    const distance = distances.get(idOf(current))!;
    for (const direction of DIRECTIONS) {
      const next = stepFrom(current, direction);
      const id = idOf(next);
      if (tileAt(floor, next) !== 'floor' || blocked.has(id) || distances.has(id)) continue;
      distances.set(id, distance + 1);
      queue.push(next);
    }
  }
  return distances;
}

/** Counts mandatory encounters assuming a single hit per correct answer and no wrong answers. */
function questionBudget(floor: Floor): number {
  // The only locked doors lead to optional rooms, so they do not count.
  return floor.enemies
    .filter(({ role }) => role === 'main')
    .reduce((questions, { enemy }) => questions + enemy.hits, 1);
}

test('floors at every sampled depth have one short main route and a terminal exit alcove', () => {
  const layouts = new Set<string>();
  const branchCounts = new Set<number>();
  for (const floorNumber of testedDepths) {
    for (const seed of seeds) {
      for (const isBossFloor of [false, true]) {
        const definition = generateFloor(floorNumber, isBossFloor, seededRng(seed));
        const floor = parseFloor(definition, ENEMY_LEGEND);
        const detail = `depth ${floorNumber}, seed ${seed}, boss ${isBossFloor}`;
        assert.deepEqual(validateFloor(floor), [], detail);
        assert.equal(floor.isBossFloor, isBossFloor, detail);
        assert.ok(floor.tiles.some((row) => row.includes('void')), detail);
        assert.ok(floor.doors.length >= OPTIONAL_ROOMS_MIN && floor.doors.length <= OPTIONAL_ROOMS_MAX, detail);
        assert.ok(floor.enemies.some(({ role }) => role === 'optional'), detail);
        const { graph, nodeAt } = roomGraph(floor);
        const walkable = floor.tiles.flat().filter((tile) => tile === 'floor').length;
        assert.equal(walkingDistances(floor, []).size, walkable, `fully connected floor: ${detail}`);
        const edgeCount = [...graph.values()].reduce((count, neighbors) => count + neighbors.size, 0) / 2;
        assert.equal(edgeCount, graph.size - 1, `no loops after collapsing rooms: ${detail}`);

        const exitApproaches = DIRECTIONS
          .map((direction) => stepFrom(floor.exit, direction))
          .filter((position) => tileAt(floor, position) === 'floor');
        assert.equal(exitApproaches.length, 1, `one walkable exit approach: ${detail}`);
        const terminalRoom = nodeAt(exitApproaches[0]!);
        assert.notEqual(terminalRoom, nodeAt(floor.entrance), detail);
        assert.notEqual(terminalRoom, nodeAt(floor.exit), detail);
        const terminalConnections = graph.get(terminalRoom)!;
        assert.equal(terminalConnections.size, 2, `final room has only one corridor plus the exit: ${detail}`);
        assert.ok(terminalConnections.has(nodeAt(floor.exit)), detail);
        const tilesWithClosedDoors = floor.tiles.map((row) => [...row]);
        for (const { position: { x, y } } of floor.doors) tilesWithClosedDoors[y]![x] = 'wall';
        assert.deepEqual(validateFloor({ ...floor, tiles: tilesWithClosedDoors, doors: [] }), [], detail);
        const blockers = floor.doors.map(({ position }) => position);
        const walk = walkingDistances(floor, blockers).get(tileId(floor, exitApproaches[0]!));
        assert.ok(walk !== undefined && walk <= floor.width + 6, `short exit walk: ${detail}`);
        const mainEnemies = floor.enemies.filter(({ role }) => role === 'main');
        if (isBossFloor) {
          assert.deepEqual(mainEnemies.map(({ enemy }) => enemy.tier), ['boss'], detail);
          assert.equal(nodeAt(mainEnemies[0]!.position), terminalRoom, `boss occupies the final room: ${detail}`);
        } else {
          const occupiedRooms = new Set(mainEnemies.map(({ position }) => nodeAt(position)));
          const roomCount = floor.width / FLOOR_ROOM_COLUMN_TILES;
          assert.equal(occupiedRooms.size, Math.min(mainEnemies.length, roomCount), `spread encounters: ${detail}`);
        }
        layouts.add(floor.tiles.map((row) => row.join(',')).join('\n'));
        branchCounts.add(floor.doors.length);
      }
    }
  }
  assert.ok(layouts.size > 2, 'changing the RNG varies the layout itself');
  assert.ok(branchCounts.size > 1, 'the number of optional rooms varies');
});

test('straight, bent, and offset room placements all occur', () => {
  const routeShapes = new Set(
    seeds.map((seed) => {
      const centers = carveFloorLayout(1, false, seededRng(seed)).mainRooms.map(roomCenterY);
      return new Set(centers).size === 1 ? 'straight' : centers[0] === centers[2] ? 'offset' : 'bent';
    }),
  );
  assert.deepEqual([...routeShapes].sort(), ['bent', 'offset', 'straight']);
});

test('opening branch doors is enough to approach every chest, even with optional fights left', () => {
  for (const seed of seeds) {
    for (const isBossFloor of [false, true]) {
      const floorNumber = seed % 2 === 0 ? 1 : firstLargestFloor;
      const floor = parseFloor(generateFloor(floorNumber, isBossFloor, seededRng(seed), true), ENEMY_LEGEND);
      const detail = `depth ${floorNumber}, seed ${seed}, boss ${isBossFloor}`;
      assert.ok(floor.chests.length >= CHESTS_PER_FLOOR_MIN && floor.chests.length <= CHESTS_PER_FLOOR_MAX, detail);
      assert.equal(floor.enemies.filter(({ role }) => role === 'review').length, 1, detail);
      const blockers = [floor.exit, ...floor.chests.map(({ position }) => position),
        ...floor.enemies.filter(({ role }) => role !== 'main').map(({ position }) => position)];
      const doorPositions = floor.doors.map(({ position }) => position);
      const withOpenDoors = walkingDistances(floor, blockers);
      const withClosedDoors = walkingDistances(floor, [...blockers, ...doorPositions]);
      for (const { position } of floor.chests) {
        const approaches = DIRECTIONS.map((direction) => stepFrom(position, direction));
        assert.ok(approaches.some((approach) => withOpenDoors.has(tileId(floor, approach))), detail);
        assert.ok(approaches.every((approach) => !withClosedDoors.has(tileId(floor, approach))), detail);
      }
    }
  }
});

test('procedural floor generation is reproducible with injected random draws', () => {
  assert.deepEqual(
    generateFloor(firstLargestFloor, false, seededRng(42)),
    generateFloor(firstLargestFloor, false, seededRng(42)),
  );
  for (const rng of [() => 0, () => 0.9999]) {
    for (const isBossFloor of [false, true]) {
      for (const floorNumber of testedDepths) {
        assert.deepEqual(validateFloor(parseFloor(generateFloor(floorNumber, isBossFloor, rng), ENEMY_LEGEND)), []);
      }
    }
  }
});

test('each room increase expands the layout until the depth cap', () => {
  for (let roomCount = FLOOR_MAIN_ROOMS_MIN; roomCount <= FLOOR_MAIN_ROOMS_MAX; roomCount++) {
    const growth = roomCount - FLOOR_MAIN_ROOMS_MIN;
    const firstFloor = growth * FLOOR_ROOM_GROWTH_INTERVAL + 1;
    const lastFloor = roomCount === FLOOR_MAIN_ROOMS_MAX ? Number.MAX_SAFE_INTEGER
      : firstFloor + FLOOR_ROOM_GROWTH_INTERVAL - 1;
    for (const floorNumber of [firstFloor, lastFloor]) {
      const floor = parseFloor(generateFloor(floorNumber, false, seededRng(21)), ENEMY_LEGEND);
      assert.equal(floor.width, roomCount * FLOOR_ROOM_COLUMN_TILES);
      assert.equal(floor.height, FLOOR_START_HEIGHT_TILES + growth * FLOOR_HEIGHT_GROWTH_TILES);
      assert.equal(carveFloorLayout(floorNumber, false, seededRng(21)).mainRooms.length, roomCount);
      assert.ok(floor.width <= FLOOR_WIDTH_TILES && floor.height <= FLOOR_HEIGHT_TILES);
    }
  }
});

test('normal floors keep their early budget and add encounters beyond the old eight-question limit', () => {
  const midFloor = firstLargestFloor + FLOOR_QUESTION_GROWTH_INTERVAL;
  for (const seed of seeds) {
    const budgetAt = (floorNumber: number) =>
      questionBudget(parseFloor(generateFloor(floorNumber, false, seededRng(seed)), ENEMY_LEGEND));
    const early = budgetAt(1);
    const mid = budgetAt(midFloor);
    assert.ok(early >= FLOOR_QUESTIONS_MIN && early <= FLOOR_QUESTIONS_MAX, `early: ${early}`);
    assert.ok(mid > 8 && mid < FLOOR_QUESTION_BUDGET_CAP, `mid: ${mid}`);
    assert.equal(budgetAt(Number.MAX_SAFE_INTEGER), FLOOR_QUESTION_BUDGET_CAP);
  }
});
