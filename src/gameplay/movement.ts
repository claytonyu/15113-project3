/**
 * Moving on a floor and the interactions it triggers (GAMEPLAY.md > Level
 * Layout, LEARNING.md > Flashcards and Answering). This module only reports
 * what the player bumped; the run loop decides on questions and combat, then
 * calls `defeatEnemy` or `unlockDoor` once the player has earned it.
 */
import {
  samePosition,
  tileAt,
  type Chest,
  type Direction,
  type Door,
  type Floor,
  type FloorEnemy,
  type Position,
} from '../model/floor.ts';

/**
 * What one move attempt did. Enemies, locked doors and the exit block the
 * move: the player stays put and the interaction starts. `exitLocked` asks no
 * question, so the UI can just say the main enemies are still standing.
 */
export type MoveResult =
  | { type: 'moved'; to: Position }
  | { type: 'blocked' }
  | { type: 'enemy'; enemy: FloorEnemy }
  | { type: 'door'; door: Door }
  | { type: 'chest'; chest: Chest }
  | { type: 'exitLocked'; mainEnemiesLeft: number }
  | { type: 'exit' };

const STEPS: Record<Direction, Position> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** The position one step from `from` in `direction`. */
export function stepFrom(from: Position, direction: Direction): Position {
  const step = STEPS[direction];
  return { x: from.x + step.x, y: from.y + step.y };
}

/** Tries to move the player one tile. Only a `moved` result changes the floor. */
export function movePlayer(floor: Floor, direction: Direction): MoveResult {
  const target = stepFrom(floor.player, direction);
  if (tileAt(floor, target) !== 'floor') {
    return { type: 'blocked' };
  }
  const enemy = floor.enemies.find((placed) => samePosition(placed.position, target));
  if (enemy) {
    return { type: 'enemy', enemy };
  }
  const door = floor.doors.find((d) => samePosition(d.position, target));
  if (door && !door.open) {
    return { type: 'door', door };
  }
  const chest = floor.chests.find((placed) => samePosition(placed.position, target));
  if (chest) {
    return { type: 'chest', chest };
  }
  if (samePosition(floor.exit, target)) {
    const mainEnemiesLeft = countMainEnemiesLeft(floor);
    return mainEnemiesLeft > 0 ? { type: 'exitLocked', mainEnemiesLeft } : { type: 'exit' };
  }
  floor.player = target;
  return { type: 'moved', to: target };
}

/** Removes a defeated enemy from the map, freeing its tile. Does nothing if it is already gone. */
export function defeatEnemy(floor: Floor, enemy: FloorEnemy): void {
  floor.enemies = floor.enemies.filter((placed) => placed !== enemy);
}

/** Opens a door for the rest of the floor, so it never asks again. */
export function unlockDoor(door: Door): void {
  door.open = true;
}

/** Removes a collected chest from the floor. */
export function collectChest(floor: Floor, chest: Chest): void {
  floor.chests = floor.chests.filter((placed) => placed !== chest);
}

export function countMainEnemiesLeft(floor: Floor): number {
  return floor.enemies.filter((placed) => placed.role === 'main').length;
}

/** A floor is clear, and its exit unlocked, once every main enemy is defeated. */
export function isFloorClear(floor: Floor): boolean {
  return countMainEnemiesLeft(floor) === 0;
}
