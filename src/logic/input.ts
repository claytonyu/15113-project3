/**
 * Turns raw input into a move direction (GAMEPLAY.md > Level Layout).
 * Pure functions of key names and grid positions, so the DOM code only
 * forwards `KeyboardEvent.key` and the tapped tile.
 */
import type { Direction, Position } from '../model/floor.ts';

const KEY_DIRECTIONS: Record<string, Direction> = {
  w: 'up',
  a: 'left',
  s: 'down',
  d: 'right',
  arrowup: 'up',
  arrowleft: 'left',
  arrowdown: 'down',
  arrowright: 'right',
};

/**
 * The direction for a `KeyboardEvent.key`, or null for any other key
 * (including `DOUBLE_DOWN_KEY`). Case-insensitive so Shift or Caps Lock
 * do not stop movement.
 */
export function keyToDirection(key: string): Direction | null {
  return KEY_DIRECTIONS[key.toLowerCase()] ?? null;
}

/**
 * One step from the player toward a tapped tile, along the axis with the
 * larger distance (horizontal on a tie, since floors are wider than tall).
 * Returns null when the player's own tile is tapped.
 */
export function tapToDirection(player: Position, target: Position): Direction | null {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  if (dx === 0 && dy === 0) {
    return null;
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'down' : 'up';
}
