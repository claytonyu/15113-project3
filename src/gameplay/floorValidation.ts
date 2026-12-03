/**
 * Checks that a floor is playable (GAMEPLAY.md > Level Layout). Used by the
 * tests on the hand-made floors, and meant for the procedural generator to
 * check its own output.
 */
import { FLOOR_HEIGHT_TILES, FLOOR_WIDTH_TILES } from '../config.ts';
import { samePosition, tileAt, type Floor, type Position } from '../model/floor.ts';
import { stepFrom } from './movement.ts';

const DIRECTIONS = ['up', 'down', 'left', 'right'] as const;

/** Returns every problem found, or an empty list if the floor is valid. */
export function validateFloor(floor: Floor): string[] {
  const problems: string[] = [];
  if (floor.width > FLOOR_WIDTH_TILES || floor.height > FLOOR_HEIGHT_TILES) {
    problems.push(`size ${floor.width}x${floor.height} exceeds ${FLOOR_WIDTH_TILES}x${FLOOR_HEIGHT_TILES}`);
  }
  if (floor.tiles.length !== floor.height || floor.tiles.some((row) => row.length !== floor.width)) {
    problems.push('tile grid does not match width and height');
  }
  // Walls must enclose the walkable area so nothing leads off the map.
  floor.tiles.forEach((row, y) =>
    row.forEach((tile, x) => {
      if (tile === 'floor' && DIRECTIONS.some((d) => tileAt(floor, stepFrom({ x, y }, d)) === 'void')) {
        problems.push(`floor tile at (${x}, ${y}) touches void or the map edge`);
      }
    }),
  );

  const things: { label: string; position: Position }[] = [
    { label: 'entrance', position: floor.entrance },
    { label: 'exit', position: floor.exit },
    ...floor.doors.map((door) => ({ label: 'door', position: door.position })),
    ...floor.chests.map((chest) => ({ label: 'chest', position: chest.position })),
    ...floor.enemies.map((placed) => ({ label: `${placed.role} ${placed.enemy.id}`, position: placed.position })),
  ];
  things.forEach((thing, i) => {
    const at = `${thing.label} at (${thing.position.x}, ${thing.position.y})`;
    if (tileAt(floor, thing.position) !== 'floor') {
      problems.push(`${at} is not on a floor tile`);
    }
    if (things.slice(0, i).some((other) => samePosition(other.position, thing.position))) {
      problems.push(`${at} shares its tile`);
    }
  });

  const reached = reachableFromEntrance(floor);
  if (!isReached(reached, floor.exit)) {
    problems.push('exit is not reachable from the entrance');
  }
  for (const placed of floor.enemies) {
    if (placed.role === 'main' && !isReached(reached, placed.position)) {
      problems.push(`main ${placed.enemy.id} at (${placed.position.x}, ${placed.position.y}) is not reachable`);
    }
  }
  return problems;
}

/**
 * Tiles the player can stand on after clearing whatever is required. Doors
 * and main enemies count as passable because the player must get past them
 * anyway. Optional and review enemies count as walls, so a floor fails if one
 * stands on the only path, which would make it required in practice.
 */
function reachableFromEntrance(floor: Floor): Set<string> {
  const isPassable = (p: Position) =>
    tileAt(floor, p) === 'floor' &&
    !samePosition(p, floor.exit) &&
    !floor.chests.some((chest) => samePosition(chest.position, p)) &&
    !floor.enemies.some((placed) => placed.role !== 'main' && samePosition(placed.position, p));
  const seen = new Set([key(floor.entrance)]);
  const queue = [floor.entrance];
  for (let current = queue.shift(); current; current = queue.shift()) {
    for (const direction of DIRECTIONS) {
      const next = stepFrom(current, direction);
      if (!seen.has(key(next)) && isPassable(next)) {
        seen.add(key(next));
        queue.push(next);
      }
    }
  }
  return seen;
}

/** A target counts as reached if the player can stand on it or bump it from a neighbor. */
function isReached(reached: Set<string>, target: Position): boolean {
  return reached.has(key(target)) || DIRECTIONS.some((d) => reached.has(key(stepFrom(target, d))));
}

function key(p: Position): string {
  return `${p.x},${p.y}`;
}
