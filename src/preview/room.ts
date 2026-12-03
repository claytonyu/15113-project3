/** Layout and DOM drawing for the single room shown in the Step 8 preview. */
import type { Floor, FloorDefinition, Position } from '../model/floor.ts';
import { paint, type ArtKey } from '../ui/skin/assets.ts';

export const emberGate: FloorDefinition = {
  id: 'ember-gate-preview',
  map: [
    ' ########## ',
    ' ########## ',
    ' #...>....# ',
    ' #........# ',
    ' #........# ',
    ' #...@m...# ',
    ' #........# ',
    ' #........# ',
    ' #........# ',
    ' ########## ',
  ],
};

const TORCH_COLUMNS = [3, 8];

/** Draws the terrain once so a character can animate without a map redraw. */
export function drawRoom(room: HTMLElement, floor: Floor) {
  room.style.setProperty('--columns', String(floor.width));
  room.style.setProperty('--rows', String(floor.height));
  const fragment = document.createDocumentFragment();
  floor.tiles.forEach((row, y) => row.forEach((tile, x) => {
    const element = placed(`tile tile--${tile}`, { x, y });
    const asset = terrainAt(floor, x, y);
    if (asset === 'torch') element.classList.add('tile--torch');
    paint(element, asset);
    fragment.append(element);
  }));

  const hero = placed('actor actor--hero', floor.player);
  paint(hero, 'hero');
  const imp = placed('actor actor--imp', floor.enemies[0]!.position);
  paint(imp, 'imp');
  // Draw the entrance to the exit on the wall above its interaction tile.
  const gate = placed('gate', { x: floor.exit.x, y: floor.exit.y - 1 });
  paint(gate, 'gateClosed');
  room.replaceChildren(fragment, gate, hero, imp);
  return { hero, imp, gate };
}

/** Picks the connected masonry pieces for this rectangular preview room. */
function terrainAt(floor: Floor, x: number, y: number): ArtKey {
  const row = floor.tiles[y];
  const tile = row?.[x];
  if (tile === 'void') return 'shadow';
  if (tile !== 'wall') return (x + y * 2) % 7 === 0 ? 'scuffedGround' : 'ground';

  const westEdge = row?.[x - 1] === 'void';
  const eastEdge = row?.[x + 1] === 'void';
  if (y === 0) return westEdge ? 'northWest' : eastEdge ? 'northEast' : 'north';
  if (y === floor.height - 1) return westEdge ? 'southWest' : eastEdge ? 'southEast' : 'south';
  if (westEdge) return 'west';
  if (eastEdge) return 'east';
  return TORCH_COLUMNS.includes(x) ? 'torch' : 'wallFace';
}

/** Places a tile or actor on the same grid. */
function placed(className: string, { x, y }: Position): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = className;
  element.style.gridArea = `${y + 1} / ${x + 1}`;
  return element;
}
