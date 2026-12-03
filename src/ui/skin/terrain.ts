/** Chooses wall edges from the shape of each room without changing the floor. */
import { tileAt, type Floor, type Position } from '../../model/floor.ts';
import type { ArtKey } from './assets.ts';

/** Returns the tile's sprite key. Rock outside the floor uses the map background. */
export function terrainArt(floor: Floor, { x, y }: Position): ArtKey | undefined {
  const tile = tileAt(floor, { x, y });
  if (tile === 'void') return;
  if (tile === 'floor') return (x + y * 2) % 7 === 0 ? 'scuffedGround' : 'ground';

  const north = tileAt(floor, { x, y: y - 1 });
  const east = tileAt(floor, { x: x + 1, y });
  const south = tileAt(floor, { x, y: y + 1 });
  const west = tileAt(floor, { x: x - 1, y });

  // A corner joins two wall tiles with walkable space on their inside diagonal.
  if (north === 'void' && west === 'void' && tileAt(floor, { x: x + 1, y: y + 1 }) === 'floor') return 'northWest';
  if (north === 'void' && east === 'void' && tileAt(floor, { x: x - 1, y: y + 1 }) === 'floor') return 'northEast';
  if (south === 'void' && west === 'void' && tileAt(floor, { x: x + 1, y: y - 1 }) === 'floor') return 'southWest';
  if (south === 'void' && east === 'void' && tileAt(floor, { x: x - 1, y: y - 1 }) === 'floor') return 'southEast';

  if (south === 'floor' && north === 'void') return 'north';
  if (north === 'floor' && south === 'void') return 'south';
  if (east === 'floor' && west === 'void') return 'west';
  if (west === 'floor' && east === 'void') return 'east';
  return 'wallFace';
}
