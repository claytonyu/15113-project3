/**
 * Generates a room-and-corridor floor as a text map. The main rooms run across
 * the middle, with room for a bypass above and optional branches below.
 */
import {
  CHESTS_PER_FLOOR_MAX,
  CHESTS_PER_FLOOR_MIN,
  FLOOR_BYPASS_CHANCE,
  FLOOR_HEIGHT_TILES,
  FLOOR_QUESTION_BUDGET_CAP,
  FLOOR_QUESTION_GROWTH_INTERVAL,
  FLOOR_QUESTIONS_MAX,
  FLOOR_QUESTIONS_MIN,
  FLOOR_WIDTH_TILES,
  OPTIONAL_ROOMS_MAX,
  OPTIONAL_ROOMS_MIN,
} from '../config.ts';
import { ENEMY_LEGEND } from '../data/floors.ts';
import type { FloorDefinition, Position } from '../model/floor.ts';
import { shuffle, type Rng } from '../shared/random.ts';

interface Room {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MAIN_ROOM_COUNT = 3;
const NORMAL_ROOM_WIDTH_MIN = 4;
const NORMAL_ROOM_WIDTH_MAX = 6;
const NORMAL_ROOM_HEIGHT_MIN = 3;
const NORMAL_ROOM_HEIGHT_MAX = 4;
const BOSS_ROOM_HEIGHT = 6;
const ENEMY_PLACEMENTS = Object.entries(ENEMY_LEGEND);
const MAIN_ENEMIES = ENEMY_PLACEMENTS
  .filter(([, placement]) => placement.role === 'main' && placement.definition.tier !== 'boss');
const BOSS_MARKERS = ENEMY_PLACEMENTS
  .filter(([, placement]) => placement.role === 'main' && placement.definition.tier === 'boss')
  .map(([marker]) => marker);
const OPTIONAL_MARKERS = ENEMY_PLACEMENTS
  .filter(([, placement]) => placement.role === 'optional')
  .map(([marker]) => marker);

/** Builds one floor, keeping locked doors and optional enemies off both main routes. */
export function generateFloor(
  floorNumber: number,
  isBossFloor: boolean,
  rng: Rng = Math.random,
  includeReviewEnemy = false,
): FloorDefinition {
  const grid = Array.from({ length: FLOOR_HEIGHT_TILES }, () => Array<string>(FLOOR_WIDTH_TILES).fill(' '));
  const spineY = Math.floor(FLOOR_HEIGHT_TILES / 2) - 1;
  const columnWidth = Math.floor(FLOOR_WIDTH_TILES / MAIN_ROOM_COUNT);
  const columns = Array.from({ length: MAIN_ROOM_COUNT }, (_, index) => {
    const left = index * columnWidth + 1;
    const center = index * columnWidth + Math.floor(columnWidth / 2);
    const bossRoom = isBossFloor && index === MAIN_ROOM_COUNT - 1;
    const width = bossRoom ? NORMAL_ROOM_WIDTH_MAX : randomInt(NORMAL_ROOM_WIDTH_MIN, NORMAL_ROOM_WIDTH_MAX, rng);
    const height = bossRoom ? BOSS_ROOM_HEIGHT : randomInt(NORMAL_ROOM_HEIGHT_MIN, NORMAL_ROOM_HEIGHT_MAX, rng);
    const x = randomInt(left, left + columnWidth - width - 2, rng);
    const mainRoom = { x, y: spineY - Math.floor(height / 2), width, height };
    return { left, center, mainRoom };
  });
  const firstX = columns[0]!.center;
  const lastX = columns[MAIN_ROOM_COUNT - 1]!.center;

  carveCorridor(grid, { x: firstX, y: spineY }, { x: lastX, y: spineY });
  if (rng() < FLOOR_BYPASS_CHANCE) {
    const turnY = randomInt(1, 2, rng);
    carveCorridor(grid, { x: firstX, y: spineY }, { x: firstX, y: turnY });
    carveCorridor(grid, { x: firstX, y: turnY }, { x: lastX, y: turnY });
    carveCorridor(grid, { x: lastX, y: turnY }, { x: lastX, y: spineY });
  }
  // Keep the entrance and exit off the paths that connect to other rooms.
  const roomTiles = columns.map(({ mainRoom }) => carveRoom(grid, mainRoom).filter(({ y }) => y !== spineY));
  const entrance = shuffle(roomTiles[0]!.filter(({ x }) => x !== firstX), rng)[0]!;
  const endTiles = roomTiles[MAIN_ROOM_COUNT - 1]!;
  const exit = shuffle(endTiles.filter(({ x }) => x !== lastX), rng)[0]!;
  grid[entrance.y]![entrance.x] = '@';
  grid[exit.y]![exit.x] = '>';
  if (isBossFloor) {
    const boss = shuffle(endTiles, rng).find(({ x, y }) => grid[y]![x] === '.')!;
    grid[boss.y]![boss.x] = BOSS_MARKERS[randomInt(0, BOSS_MARKERS.length - 1, rng)]!;
  } else {
    placeMainEnemies(grid, roomTiles.flat(), floorNumber, rng);
  }

  const sideRoomCount = randomInt(OPTIONAL_ROOMS_MIN, OPTIONAL_ROOMS_MAX, rng);
  const chestSpots: Position[] = [];
  const sideRooms = shuffle(columns, rng).slice(0, sideRoomCount);
  for (const [index, { left, center, mainRoom }] of sideRooms.entries()) {
    const width = randomInt(NORMAL_ROOM_WIDTH_MIN, NORMAL_ROOM_WIDTH_MAX, rng);
    const height = randomInt(NORMAL_ROOM_HEIGHT_MIN, NORMAL_ROOM_HEIGHT_MAX, rng);
    const y = FLOOR_HEIGHT_TILES - height - 1;
    // Only carve beyond the existing main room so the corridor cannot erase an enemy.
    const corridorStart = { x: center, y: mainRoom.y + mainRoom.height };
    carveCorridor(grid, corridorStart, { x: center, y });
    const tiles = carveRoom(grid, { x: randomInt(left, left + columnWidth - width - 2, rng), y, width, height });
    grid[y - 1]![center] = '+';
    const enemy = shuffle(tiles.filter((tile) => tile.y > y), rng)[0]!;
    grid[enemy.y]![enemy.x] = includeReviewEnemy && index === 0
      ? 'r'
      : OPTIONAL_MARKERS[randomInt(0, OPTIONAL_MARKERS.length - 1, rng)]!;
    // Keep the entrance row clear so each branch has room to approach its loot.
    chestSpots.push(...tiles.filter((tile) => tile.y > y && tile !== enemy));
  }
  const chestCount = randomInt(CHESTS_PER_FLOOR_MIN, CHESTS_PER_FLOOR_MAX, rng);
  for (const { x, y } of shuffle(chestSpots, rng).slice(0, chestCount)) {
    grid[y]![x] = 'c';
  }

  // Passable tiles need walls along their edges. Leave the rest as void so
  // the outline follows the rooms and corridors instead of filling a rectangle.
  const map = grid.map((row, y) => row.map((tile, x) => {
    if (tile !== ' ') return tile;
    const neighbors = [row[x - 1], row[x + 1], grid[y - 1]?.[x], grid[y + 1]?.[x]];
    return neighbors.some((neighbor) => neighbor !== undefined && neighbor !== ' ') ? '#' : ' ';
  }).join(''));
  return { id: `generated_${floorNumber}`, map };
}

/** Draws a room and returns its tiles as candidates for placement. */
function carveRoom(grid: string[][], room: Room): Position[] {
  const tiles: Position[] = [];
  for (let y = room.y; y < room.y + room.height; y++) {
    for (let x = room.x; x < room.x + room.width; x++) {
      grid[y]![x] = '.';
      tiles.push({ x, y });
    }
  }
  return tiles;
}

/** Joins aligned points with a one-tile-wide passage. */
function carveCorridor(grid: string[][], a: Position, b: Position): void {
  carveRoom(grid, {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x) + 1,
    height: Math.abs(a.y - b.y) + 1,
  });
}

/** Spends a bounded encounter budget on main enemies. One question is reserved for the exit. */
function placeMainEnemies(grid: string[][], roomTiles: Position[], floorNumber: number, rng: Rng): void {
  const depthBonus = Math.floor((floorNumber - 1) / FLOOR_QUESTION_GROWTH_INTERVAL);
  const budget = randomInt(
    Math.min(FLOOR_QUESTION_BUDGET_CAP, FLOOR_QUESTIONS_MIN + depthBonus),
    Math.min(FLOOR_QUESTION_BUDGET_CAP, FLOOR_QUESTIONS_MAX + depthBonus),
    rng,
  );
  const free = shuffle(roomTiles.filter(({ x, y }) => grid[y]![x] === '.'), rng);
  let hitsLeft = budget - 1;
  while (hitsLeft > 0) {
    const choices = MAIN_ENEMIES.filter(([, { definition }]) => definition.hits <= hitsLeft);
    const [marker, { definition }] = choices[randomInt(0, choices.length - 1, rng)]!;
    const { x, y } = free.pop()!;
    grid[y]![x] = marker;
    hitsLeft -= definition.hits;
  }
}

/** Samples an integer from an inclusive range. */
function randomInt(min: number, max: number, rng: Rng): number {
  return min + Math.floor(rng() * (max - min + 1));
}
