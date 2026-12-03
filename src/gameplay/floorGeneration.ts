/** Furnishes a carved floor with entrances, encounters, and optional rewards. */
import {
  CHESTS_PER_FLOOR_MAX,
  CHESTS_PER_FLOOR_MIN,
  FLOOR_QUESTION_BUDGET_CAP,
  FLOOR_QUESTION_GROWTH_INTERVAL,
  FLOOR_QUESTIONS_MAX,
  FLOOR_QUESTIONS_MIN,
} from '../config.ts';
import { ENEMY_LEGEND } from '../data/floors.ts';
import type { FloorDefinition, Position } from '../model/floor.ts';
import { shuffle, type Rng } from '../shared/random.ts';
import { carveFloorLayout, randomInt, roomCenterY, roomTiles, type Room } from './floorLayout.ts';

const ENEMY_PLACEMENTS = Object.entries(ENEMY_LEGEND);
const MAIN_ENEMIES = ENEMY_PLACEMENTS
  .filter(([, placement]) => placement.role === 'main' && placement.definition.tier !== 'boss');
const BOSS_MARKERS = ENEMY_PLACEMENTS
  .filter(([, placement]) => placement.role === 'main' && placement.definition.tier === 'boss')
  .map(([marker]) => marker);
const OPTIONAL_MARKERS = ENEMY_PLACEMENTS
  .filter(([, placement]) => placement.role === 'optional')
  .map(([marker]) => marker);

/** Builds one floor, with its locked doors and rewards on optional branches. */
export function generateFloor(
  floorNumber: number,
  isBossFloor: boolean,
  rng: Rng = Math.random,
  includeReviewEnemy = false,
): FloorDefinition {
  const layout = carveFloorLayout(floorNumber, isBossFloor, rng);
  const { grid, mainRooms, exit } = layout;
  const startingRoom = mainRooms[0]!;
  const entrance = shuffle(offPassageTiles(startingRoom), rng)[0]!;
  grid[entrance.y]![entrance.x] = '@';
  grid[exit.y]![exit.x] = '>';

  if (isBossFloor) {
    placeBoss(grid, mainRooms[mainRooms.length - 1]!, rng);
  } else {
    placeMainEnemies(grid, mainRooms, floorNumber, rng);
  }
  furnishBranches(layout, includeReviewEnemy, rng);

  const map = surroundWithWalls(grid, layout.mirrorHorizontally);
  return { id: `generated_${floorNumber}`, map };
}

/** Places the boss inside the arena between the entrance and the exit alcove. */
function placeBoss(grid: string[][], room: Room, rng: Rng): void {
  const x = room.x + Math.floor(room.width / 2);
  grid[roomCenterY(room)]![x] = BOSS_MARKERS[randomInt(0, BOSS_MARKERS.length - 1, rng)]!;
}

/** Spends a bounded encounter budget across main rooms. One question is reserved for the exit. */
function placeMainEnemies(grid: string[][], rooms: Room[], floorNumber: number, rng: Rng): void {
  const depthBonus = Math.floor((floorNumber - 1) / FLOOR_QUESTION_GROWTH_INTERVAL);
  const budget = randomInt(
    Math.min(FLOOR_QUESTION_BUDGET_CAP, FLOOR_QUESTIONS_MIN + depthBonus),
    Math.min(FLOOR_QUESTION_BUDGET_CAP, FLOOR_QUESTIONS_MAX + depthBonus),
    rng,
  );
  const byRoom = shuffle(rooms, rng).map((room) => (
    shuffle(offPassageTiles(room).filter(({ x, y }) => grid[y]![x] === '.'), rng)
  ));
  let hitsLeft = budget - 1;
  for (let encounter = 0; hitsLeft > 0; encounter++) {
    const choices = MAIN_ENEMIES.filter(([, { definition }]) => definition.hits <= hitsLeft);
    const [marker, { definition }] = choices[randomInt(0, choices.length - 1, rng)]!;
    const { x, y } = byRoom[encounter % byRoom.length]!.pop()!;
    grid[y]![x] = marker;
    hitsLeft -= definition.hits;
  }
}

/** Keeps required enemies out of corridor mouths and away from the exit approach. */
function offPassageTiles(room: Room): Position[] {
  return roomTiles(room).filter(({ y }) => y !== roomCenterY(room));
}

/** Places optional fights beside their doorway and leaves a clear approach to chest tiles. */
function furnishBranches(layout: ReturnType<typeof carveFloorLayout>, includeReviewEnemy: boolean, rng: Rng): void {
  const { grid, branches } = layout;
  const chestSpots = branches.map(({ room, door, entryY }, index) => {
    grid[door.y]![door.x] = '+';
    const tiles = roomTiles(room);
    const { x, y } = shuffle(tiles.filter((tile) => tile.y === entryY && tile.x !== door.x), rng)[0]!;
    const optionalMarker = OPTIONAL_MARKERS[randomInt(0, OPTIONAL_MARKERS.length - 1, rng)]!;
    grid[y]![x] = includeReviewEnemy && index === 0 ? 'r' : optionalMarker;
    const backY = entryY === room.y ? room.y + room.height - 1 : room.y;
    return shuffle(tiles.filter((tile) => tile.y === backY), rng);
  });
  const chestCount = randomInt(CHESTS_PER_FLOOR_MIN, CHESTS_PER_FLOOR_MAX, rng);
  for (let index = 0; index < chestCount; index++) {
    const { x, y } = chestSpots[index % chestSpots.length]!.pop()!;
    grid[y]![x] = 'c';
  }
}

/** Encloses passable tiles and leaves the rest of the map as void. */
function surroundWithWalls(grid: string[][], mirrorHorizontally: boolean): string[] {
  return grid.map((row, y) => {
    const enclosed = row.map((tile, x) => {
      if (tile !== ' ') return tile;
      const neighbors = [row[x - 1], row[x + 1], grid[y - 1]?.[x], grid[y + 1]?.[x]];
      return neighbors.some((neighbor) => neighbor !== undefined && neighbor !== ' ') ? '#' : ' ';
    });
    return (mirrorHorizontally ? enclosed.reverse() : enclosed).join('');
  });
}
