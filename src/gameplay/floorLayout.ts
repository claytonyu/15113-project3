/**
 * Carves the floor before any encounters are placed. Main rooms occupy
 * separate columns, leaving a wall gap for bends and short side branches.
 */
import {
  FLOOR_HEIGHT_GROWTH_TILES,
  FLOOR_MAIN_ROOMS_MAX,
  FLOOR_MAIN_ROOMS_MIN,
  FLOOR_ROOM_COLUMN_TILES,
  FLOOR_ROOM_GROWTH_INTERVAL,
  FLOOR_START_HEIGHT_TILES,
  OPTIONAL_ROOMS_MAX,
  OPTIONAL_ROOMS_MIN,
} from '../config.ts';
import type { Position } from '../model/floor.ts';
import { shuffle, type Rng } from '../shared/random.ts';

export interface Room {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface OptionalBranch {
  room: Room;
  door: Position;
  /** The edge facing the entrance to the branch. */
  entryY: number;
}

interface FloorLayout {
  grid: string[][];
  mainRooms: Room[];
  branches: OptionalBranch[];
  exit: Position;
  mirrorHorizontally: boolean;
}

const NORMAL_ROOM_WIDTH_MIN = 4;
const NORMAL_ROOM_WIDTH_MAX = 5;
const NORMAL_ROOM_HEIGHT_MIN = 3;
const NORMAL_ROOM_HEIGHT_MAX = 4;
const BOSS_ROOM_HEIGHT = 6;
const BRANCH_CORRIDOR_MAX = 3;
const MAIN_ROUTE_SHAPES = ['straight', 'bent', 'offset'] as const;

/** Preserves the early floor shapes without adding a bend for every new room. */
function mainRouteOffsets(roomCount: number, rng: Rng): number[] {
  const shape = MAIN_ROUTE_SHAPES[randomInt(0, MAIN_ROUTE_SHAPES.length - 1, rng)]!;
  const middle = Math.floor(roomCount / 2);
  return Array.from({ length: roomCount }, (_, index) => {
    if (shape === 'straight') return 0;
    if (shape === 'bent') return index <= middle ? -2 : 2;
    return index === middle ? -3 : 0;
  });
}

/** Builds a single main route and reserves its final room for the exit. */
export function carveFloorLayout(floorNumber: number, isBossFloor: boolean, rng: Rng): FloorLayout {
  const growth = Math.min(
    Math.floor((floorNumber - 1) / FLOOR_ROOM_GROWTH_INTERVAL),
    FLOOR_MAIN_ROOMS_MAX - FLOOR_MAIN_ROOMS_MIN,
  );
  const roomCount = FLOOR_MAIN_ROOMS_MIN + growth;
  const columnWidth = FLOOR_ROOM_COLUMN_TILES;
  const width = roomCount * columnWidth;
  const height = FLOOR_START_HEIGHT_TILES + growth * FLOOR_HEIGHT_GROWTH_TILES;
  const grid = Array.from({ length: height }, () => Array<string>(width).fill(' '));
  const offsets = mainRouteOffsets(roomCount, rng);
  const baseline = randomInt(Math.floor(height / 2) - 1, Math.floor(height / 2), rng);
  const verticalDirection = rng() < 0.5 ? -1 : 1;
  const mainRooms = offsets.map((offset, column) => {
    const bossRoom = isBossFloor && column === roomCount - 1;
    const width = bossRoom ? NORMAL_ROOM_WIDTH_MAX : randomInt(NORMAL_ROOM_WIDTH_MIN, NORMAL_ROOM_WIDTH_MAX, rng);
    const height = bossRoom ? BOSS_ROOM_HEIGHT : randomInt(NORMAL_ROOM_HEIGHT_MIN, NORMAL_ROOM_HEIGHT_MAX, rng);
    const x = column * columnWidth + randomInt(1, columnWidth - width - 2, rng);
    return { x, y: baseline + offset * verticalDirection - Math.floor(height / 2), width, height };
  });

  for (const [index, room] of mainRooms.entries()) {
    carveRoom(grid, room);
    const previous = mainRooms[index - 1];
    if (previous) connectMainRooms(grid, previous, room);
  }

  const terminal = mainRooms[mainRooms.length - 1]!;
  const exit = { x: terminal.x + terminal.width, y: roomCenterY(terminal) };
  grid[exit.y]![exit.x] = '.';

  const branchCount = randomInt(OPTIONAL_ROOMS_MIN, OPTIONAL_ROOMS_MAX, rng);
  const parents = shuffle(mainRooms.slice(0, -1), rng).slice(0, branchCount);
  const branches = parents.map((parent) => carveBranch(grid, parent, rng));
  return { grid, mainRooms, branches, exit, mirrorHorizontally: rng() < 0.5 };
}

/** Uses the middle lane of each room for its main corridor. */
export function roomCenterY(room: Room): number {
  return room.y + Math.floor(room.height / 2);
}

/** Lists the cells within a room for carving or object placement. */
export function roomTiles(room: Room): Position[] {
  const positions: Position[] = [];
  for (let y = room.y; y < room.y + room.height; y++) {
    for (let x = room.x; x < room.x + room.width; x++) positions.push({ x, y });
  }
  return positions;
}

/** Samples an integer from an inclusive range. */
export function randomInt(min: number, max: number, rng: Rng): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/** The bend stays at least one wall tile away from both room edges. */
function connectMainRooms(grid: string[][], left: Room, right: Room): void {
  const start = { x: left.x + left.width - 1, y: roomCenterY(left) };
  const end = { x: right.x, y: roomCenterY(right) };
  const turnX = Math.floor((start.x + end.x) / 2);
  carvePassage(grid, start, { x: turnX, y: start.y });
  carvePassage(grid, { x: turnX, y: start.y }, { x: turnX, y: end.y });
  carvePassage(grid, { x: turnX, y: end.y }, end);
}

/** Adds a branch orthogonal to its parent, on a side with room to carve it. */
function carveBranch(grid: string[][], parent: Room, rng: Rng): OptionalBranch {
  const parentBottom = parent.y + parent.height - 1;
  const topSpace = parent.y - 2;
  const bottomSpace = grid.length - parentBottom - 3;
  const canCarveAbove = topSpace >= NORMAL_ROOM_HEIGHT_MIN;
  const canCarveBelow = bottomSpace >= NORMAL_ROOM_HEIGHT_MIN;
  const above = canCarveAbove && (!canCarveBelow || rng() < 0.5);
  const space = above ? topSpace : bottomSpace;
  const height = randomInt(NORMAL_ROOM_HEIGHT_MIN, Math.min(NORMAL_ROOM_HEIGHT_MAX, space), rng);
  const length = randomInt(1, Math.min(BRANCH_CORRIDOR_MAX, space - height + 1), rng);
  const width = randomInt(NORMAL_ROOM_WIDTH_MIN, parent.width, rng);
  const x = randomInt(parent.x, parent.x + parent.width - width, rng);
  const y = above ? parent.y - length - height : parentBottom + length + 1;
  const room = { x, y, width, height };
  const entryY = above ? y + height - 1 : y;
  const passageX = randomInt(x + 1, x + width - 2, rng);
  const door = { x: passageX, y: above ? parent.y - 1 : parentBottom + 1 };
  carveRoom(grid, room);
  carvePassage(grid, door, { x: passageX, y: entryY });
  return { room, door, entryY };
}

/** Carves open floor at every position in the room. */
function carveRoom(grid: string[][], room: Room): void {
  for (const { x, y } of roomTiles(room)) grid[y]![x] = '.';
}

/** Joins aligned positions with a one-tile-wide passage. */
function carvePassage(grid: string[][], a: Position, b: Position): void {
  carveRoom(grid, {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x) + 1,
    height: Math.abs(a.y - b.y) + 1,
  });
}
