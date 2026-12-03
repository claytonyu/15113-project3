/**
 * One dungeon floor (GAMEPLAY.md > Level Layout): a tile grid plus the things
 * standing on it. DOM-free. Floor definitions are text maps (see
 * `FloorDefinition`) and parsed into a live `Floor` with fresh Enemy
 * instances, so the same definition can be played again in another run.
 */
import { Enemy, type EnemyDefinition } from './gameObjects.ts';

/** A grid position. `y` grows downward, like screen rows. */
export interface Position {
  x: number;
  y: number;
}

export type Direction = 'up' | 'down' | 'left' | 'right';

/**
 * The ground under everything. `void` is outside the dungeon and `wall` is
 * its border; both block movement but are drawn differently. Doors, enemies,
 * the entrance and the exit all stand on `floor` tiles.
 */
export type Tile = 'void' | 'wall' | 'floor';

/** Main enemies must be defeated to unlock the exit; the other roles never block it. */
export type EnemyRole = 'main' | 'optional' | 'review';

/** An enemy placed on a floor. Removed from `Floor.enemies` when defeated. */
export interface FloorEnemy {
  enemy: Enemy;
  position: Position;
  role: EnemyRole;
}

/** A door blocks movement until it is unlocked, then stays open. */
export interface Door {
  position: Position;
  open: boolean;
}

/** An unopened chest. Its tile becomes walkable once collected. */
export interface Chest {
  position: Position;
}

export interface Floor {
  id: string;
  width: number;
  height: number;
  /** Indexed `tiles[y][x]`. Every row has `width` entries. */
  tiles: Tile[][];
  entrance: Position;
  /** The exit is a tile the player bumps, not one they stand on. */
  exit: Position;
  player: Position;
  doors: Door[];
  chests: Chest[];
  enemies: FloorEnemy[];
  /** Required enemies at entry, before any are defeated. */
  readonly requiredEnemyTotal: number;
  /** True when the floor has a boss-tier enemy (its boss room). */
  isBossFloor: boolean;
}

/**
 * A floor as text, one string per row. Shorter rows are padded with
 * void. Characters: ' ' void, '#' wall, '.' floor, '@' entrance, '>' exit,
 * '+' door, 'c' chest, and any character in the `EnemyLegend` for an enemy.
 */
export interface FloorDefinition {
  id: string;
  map: string[];
}

/** Maps a map character to the enemy type and role placed there. */
export type EnemyLegend = Record<string, { definition: EnemyDefinition; role: EnemyRole }>;

export interface ParseOptions {
  /**
   * Review enemies only appear once a question has been answered wrong
   * (GAMEPLAY.md > Level Layout), so the run loop can leave them out.
   * Their tiles become plain floor. Defaults to true.
   */
  includeReviewEnemies?: boolean;
}

const TILE_CHARS: Record<string, Tile> = { ' ': 'void', '#': 'wall', '.': 'floor' };

/** Builds a playable floor from a text map. Throws on characters or markers the map gets wrong. */
export function parseFloor(definition: FloorDefinition, legend: EnemyLegend, options: ParseOptions = {}): Floor {
  const includeReview = options.includeReviewEnemies ?? true;
  const width = Math.max(0, ...definition.map.map((row) => row.length));
  const height = definition.map.length;
  const tiles: Tile[][] = [];
  const entrances: Position[] = [];
  const exits: Position[] = [];
  const doors: Door[] = [];
  const chests: Chest[] = [];
  const enemies: FloorEnemy[] = [];

  for (let y = 0; y < height; y++) {
    // padEnd makes every row `width` long, so each index below exists.
    const row = definition.map[y]!.padEnd(width, ' ');
    const tileRow: Tile[] = [];
    for (let x = 0; x < width; x++) {
      const char = row[x]!;
      const position = { x, y };
      const tile = TILE_CHARS[char];
      if (tile) {
        tileRow.push(tile);
        continue;
      }
      // Every other character marks something standing on a floor tile.
      tileRow.push('floor');
      const placement = legend[char];
      if (char === '@') {
        entrances.push(position);
      } else if (char === '>') {
        exits.push(position);
      } else if (char === '+') {
        doors.push({ position, open: false });
      } else if (char === 'c') {
        chests.push({ position });
      } else if (placement) {
        if (placement.role !== 'review' || includeReview) {
          enemies.push({ enemy: new Enemy(placement.definition), position, role: placement.role });
        }
      } else {
        throw new Error(`Floor ${definition.id}: unknown map character '${char}' at (${x}, ${y}).`);
      }
    }
    tiles.push(tileRow);
  }

  const [entrance] = entrances;
  const [exit] = exits;
  if (entrances.length !== 1 || !entrance) {
    throw new Error(`Floor ${definition.id}: needs exactly one entrance '@', found ${entrances.length}.`);
  }
  if (exits.length !== 1 || !exit) {
    throw new Error(`Floor ${definition.id}: needs exactly one exit '>', found ${exits.length}.`);
  }
  return {
    id: definition.id,
    width,
    height,
    tiles,
    entrance,
    exit,
    player: { ...entrance },
    doors,
    chests,
    enemies,
    requiredEnemyTotal: enemies.filter(({ role }) => role === 'main').length,
    isBossFloor: enemies.some((placed) => placed.enemy.tier === 'boss'),
  };
}

/** The tile at a position. Anything outside the grid counts as void. */
export function tileAt(floor: Floor, position: Position): Tile {
  return floor.tiles[position.y]?.[position.x] ?? 'void';
}

export function samePosition(a: Position, b: Position): boolean {
  return a.x === b.x && a.y === b.y;
}
