/** Draws a connected masonry outline without changing the dungeon's logical tiles. */
import { tileAt, type Floor, type Position } from '../../model/floor.ts';
import type { ArtKey } from './assets.ts';

const sides = [
  { name: 'north', dx: 0, dy: -1 }, { name: 'east', dx: 1, dy: 0 },
  { name: 'south', dx: 0, dy: 1 }, { name: 'west', dx: -1, dy: 0 },
] as const;
const corners = [
  { name: 'nw', dx: 1, dy: 1, outside: ['north', 'west'] },
  { name: 'ne', dx: -1, dy: 1, outside: ['north', 'east'] },
  { name: 'sw', dx: 1, dy: -1, outside: ['south', 'west'] },
  { name: 'se', dx: -1, dy: -1, outside: ['south', 'east'] },
] as const;

type WallSide = typeof sides[number]['name'];
interface TerrainAppearance {
  art: ArtKey;
  masonry?: { exposed: WallSide[]; round?: typeof corners[number]['name'] };
}

/** A decorative corner needs two actual walls around the same walkable diagonal. */
function cornerJoins(floor: Floor, x: number, y: number, { dx, dy }: typeof corners[number]): boolean {
  return tileAt(floor, { x: x + dx, y }) === 'wall'
    && tileAt(floor, { x, y: y + dy }) === 'wall'
    && tileAt(floor, { x: x + dx, y: y + dy }) === 'floor';
}

/** Includes diagonal decoration in the outline but leaves the actual void intact. */
function isMasonry(floor: Floor, x: number, y: number): boolean {
  const tile = tileAt(floor, { x, y });
  if (tile === 'wall') return true;
  return tile === 'void' && x >= 0 && y >= 0 && x < floor.width && y < floor.height
    && corners.some((corner) => cornerJoins(floor, x, y, corner));
}

/** Paints masonry continuously across shared edges and bevels only exposed edges. */
export function terrainAppearance(floor: Floor, { x, y }: Position): TerrainAppearance | undefined {
  if (tileAt(floor, { x, y }) === 'floor') {
    return { art: (x + y * 2) % 7 === 0 ? 'scuffedGround' : 'ground' };
  }
  if (!isMasonry(floor, x, y)) return;
  const exposed = sides.filter(({ dx, dy }) => !isMasonry(floor, x + dx, y + dy)).map(({ name }) => name);
  const round = corners.find((corner) => corner.outside.every((side) => exposed.includes(side)) && cornerJoins(floor, x, y, corner))?.name;
  return { art: 'wallFace', masonry: { exposed, round } };
}
