/**
 * Draws a floor as a grid of DOM tiles with placeholder colors, and reports
 * tile taps. It only displays a `Floor`; the caller moves the player with
 * src/gameplay/movement.ts and calls `render` again. The camera keeps the player
 * in view and lets the left edge scroll clear of the powerup buttons, which
 * the caller puts in `powerupSlot` (GAMEPLAY.md > Combat and Powerups).
 */
import { MIN_TAP_TARGET_PX } from '../config.ts';
import { cameraOffset } from './camera.ts';
import { isFloorClear } from '../gameplay/movement.ts';
import { samePosition, type Floor, type Position } from '../model/floor.ts';
import './mapView.css';

/** Space between the powerup buttons and the screen edge. A style choice, not a game parameter. */
const POWERUP_GAP_PX = 8;

export class MapView {
  /** Empty overlay over the map's left edge, for the powerup buttons. */
  readonly powerupSlot: HTMLElement;
  private readonly root: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly resizeObserver: ResizeObserver;
  private readonly tileSize = MIN_TAP_TARGET_PX;
  private readonly leftInset = MIN_TAP_TARGET_PX + 2 * POWERUP_GAP_PX;
  private floor: Floor | null = null;

  /** Builds the view inside `container`. `onTileTap` gets the grid position of any tapped tile. */
  constructor(container: HTMLElement, onTileTap: (position: Position) => void) {
    this.root = document.createElement('div');
    this.root.className = 'map-view';
    this.root.style.setProperty('--tile-size', `${this.tileSize}px`);
    this.root.style.setProperty('--powerup-inset', `${this.leftInset}px`);
    this.root.style.setProperty('--powerup-gap', `${POWERUP_GAP_PX}px`);

    this.grid = document.createElement('div');
    this.grid.className = 'map-grid';
    // One listener for the whole grid, so re-rendering tiles needs no rebinding.
    this.grid.addEventListener('click', (event) => {
      const tile = (event.target as HTMLElement).closest<HTMLElement>('[data-x]');
      if (tile) {
        onTileTap({ x: Number(tile.dataset.x), y: Number(tile.dataset.y) });
      }
    });

    this.powerupSlot = document.createElement('div');
    this.powerupSlot.className = 'map-powerup-slot';

    this.root.append(this.grid, this.powerupSlot);
    container.append(this.root);
    // The camera depends on the visible size, which changes with rotation and resizing.
    this.resizeObserver = new ResizeObserver(() => this.updateCamera());
    this.resizeObserver.observe(this.root);
  }

  /** Redraws the whole floor and moves the camera to the player. */
  render(floor: Floor): void {
    this.floor = floor;
    this.grid.style.gridTemplateColumns = `repeat(${floor.width}, var(--tile-size))`;
    const exitOpen = isFloorClear(floor);
    const fragment = document.createDocumentFragment();
    floor.tiles.forEach((row, y) =>
      row.forEach((tile, x) => {
        const cell = document.createElement('div');
        cell.className = `tile tile-${tile}`;
        cell.dataset.x = String(x);
        cell.dataset.y = String(y);
        const thing = this.thingAt(floor, { x, y }, exitOpen);
        if (thing) {
          cell.append(thing);
        }
        fragment.append(cell);
      }),
    );
    this.grid.replaceChildren(fragment);
    this.updateCamera();
  }

  /** Removes the view and stops watching for resizes. */
  destroy(): void {
    this.resizeObserver.disconnect();
    this.root.remove();
  }

  /** The marker drawn on a tile: player, enemy, door, exit or entrance. Letters help tell colors apart. */
  private thingAt(floor: Floor, position: Position, exitOpen: boolean): HTMLElement | null {
    if (samePosition(floor.player, position)) {
      return marker('player', 'P', 'You');
    }
    const placed = floor.enemies.find((e) => samePosition(e.position, position));
    if (placed) {
      const label = placed.role === 'review' ? 'R' : placed.enemy.name.charAt(0);
      return marker(`enemy role-${placed.role} tier-${placed.enemy.tier}`, label, `${placed.enemy.name} (${placed.role})`);
    }
    const door = floor.doors.find((d) => samePosition(d.position, position));
    if (door) {
      return door.open ? marker('door door-open', '', 'Open door') : marker('door', 'D', 'Locked door');
    }
    if (floor.chests.some((chest) => samePosition(chest.position, position))) {
      return marker('chest', 'C', 'Locked chest');
    }
    if (samePosition(floor.exit, position)) {
      return exitOpen ? marker('exit', '>', 'Exit') : marker('exit exit-locked', '>', 'Exit (locked)');
    }
    if (samePosition(floor.entrance, position)) {
      return marker('entrance', '', 'Entrance');
    }
    return null;
  }

  private updateCamera(): void {
    if (!this.floor) {
      return;
    }
    const half = this.tileSize / 2;
    const x = cameraOffset(
      this.floor.player.x * this.tileSize + half,
      this.floor.width * this.tileSize,
      this.root.clientWidth,
      this.leftInset,
    );
    const y = cameraOffset(this.floor.player.y * this.tileSize + half, this.floor.height * this.tileSize, this.root.clientHeight);
    this.grid.style.transform = `translate(${x}px, ${y}px)`;
  }
}

function marker(classes: string, label: string, title: string): HTMLElement {
  const element = document.createElement('div');
  element.className = `thing ${classes}`;
  element.textContent = label;
  element.title = title;
  return element;
}
