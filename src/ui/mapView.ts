/**
 * Draws a floor as a grid of pixel art tiles, and reports
 * tile taps. It only displays a `Floor`; the caller moves the player with
 * src/gameplay/movement.ts and calls `render` again. The camera keeps the player
 * in view and lets the left edge scroll clear of the powerup buttons, which
 * the caller puts in `powerupSlot` (GAMEPLAY.md > Combat and Powerups).
 */
import { MIN_TAP_TARGET_PX } from '../config.ts';
import { cameraOffset } from './camera.ts';
import { countMainEnemiesLeft } from '../gameplay/movement.ts';
import { samePosition, type Floor, type FloorEnemy, type Position } from '../model/floor.ts';
import { enemyArt, paint, type ArtKey } from './skin/assets.ts';
import { terrainAppearance } from './skin/terrain.ts';
import { lunge, mountPopup, type Popup } from './skin/impacts.ts';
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
  private tiles: HTMLElement[][] = [];
  private opponent?: Position;
  private cover?: HTMLElement;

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

  /** Keeps the terrain in place while moving the camera and refreshing actors. */
  render(floor: Floor): void {
    if (floor !== this.floor) this.drawTerrain(floor);
    const requiredLeft = countMainEnemiesLeft(floor);
    for (const old of this.grid.querySelectorAll('.thing')) {
      old.parentElement?.removeAttribute('title');
      old.remove();
    }
    this.tiles.forEach((row, y) => row.forEach((tile, x) => {
      const thing = this.thingAt(floor, { x, y }, requiredLeft);
      if (thing) {
        tile.title = thing.title;
        tile.append(thing);
      }
    }));
    this.updateCamera();
  }

  /** Finds a placed sprite for an effect, without treating empty terrain as an actor. */
  spriteAt({ x, y }: Position): HTMLElement | undefined {
    return this.tiles[y]?.[x]?.querySelector<HTMLElement>('.thing') ?? undefined;
  }

  /** Updates the health label on an enemy without rebuilding the map mid-animation. */
  updateEnemyHealth({ x, y }: Position, hitsRemaining: number, hits: number): void {
    const label = this.tiles[y]?.[x]?.querySelector<HTMLElement>('.enemy-health');
    if (!label) return;
    label.textContent = `${hitsRemaining}/${hits}`;
    label.setAttribute('aria-label', `${hitsRemaining} of ${hits} hits remaining`);
  }
  /** Centers the camera between combatants while a question takes up screen space. */
  focusEncounter(opponent?: Position): void {
    this.opponent = opponent;
    this.updateCamera();
  }

  /**
   * Registers a panel that may lie over the map's right edge, such as the
   * question panel on wide screens. The camera keeps its targets clear of it.
   */
  watchCover(cover: HTMLElement): void {
    this.cover = cover;
    this.resizeObserver.observe(cover);
  }
  /** Width of the map hidden under the registered cover panel, in pixels. */
  private coveredRight(): number {
    if (!this.cover || this.cover.hidden) return 0;
    const map = this.root.getBoundingClientRect();
    const cover = this.cover.getBoundingClientRect();
    const overlapsRows = cover.top < map.bottom && cover.bottom > map.top;
    return overlapsRows ? Math.max(0, Math.min(map.right, cover.right) - Math.max(map.left, cover.left)) : 0;
  }
  /** Runs an attack animation and calls back at contact. */
  attack(from: Position, to: Position, impact: () => void): Promise<void> {
    return lunge(this.spriteAt(from), (to.x - from.x) * this.tileSize, (to.y - from.y) * this.tileSize, impact);
  }

  /** Attaches a temporary numeric or status popup to a tile, independent of its sprite. */
  popupAt({ x, y }: Position, popup: Popup | undefined): void {
    mountPopup(this.tiles[y]?.[x], popup);
  }

  /** Fades a defeated enemy over its tile after the updated map has removed it. */
  defeatSprite(defeated: FloorEnemy): HTMLElement | undefined {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { x, y } = defeated.position;
    const tile = this.tiles[y]?.[x];
    if (!tile) return;
    const sprite = enemyMarker(defeated);
    sprite.setAttribute('aria-hidden', 'true');
    sprite.classList.add('defeated-sprite');
    sprite.addEventListener('animationend', () => sprite.remove(), { once: true });
    tile.append(sprite);
    return sprite;
  }

  /** Removes the view and stops watching for resizes. */
  destroy(): void {
    this.resizeObserver.disconnect();
    this.root.remove();
  }

  /** Draws the geometry once on entry, so repeated answers leave the wall seams fixed. */
  private drawTerrain(floor: Floor): void {
    this.floor = floor;
    this.root.dataset.room = floor.isBossFloor ? 'crypt' : 'ember';
    this.grid.style.gridTemplateColumns = `repeat(${floor.width}, var(--tile-size))`;
    const fragment = document.createDocumentFragment();
    this.tiles = floor.tiles.map((row, y) => row.map((tile, x) => {
      const cell = document.createElement('div');
      cell.className = `tile tile-${tile}`;
      cell.dataset.x = String(x);
      cell.dataset.y = String(y);
      const appearance = terrainAppearance(floor, { x, y });
      if (appearance) paint(cell, appearance.art);
      if (appearance?.masonry) {
        const { exposed, round } = appearance.masonry;
        cell.classList.add('tile-masonry', ...exposed.map((edge) => `masonry-edge-${edge}`));
        if (round) cell.dataset.corner = round;
      }
      fragment.append(cell);
      return cell;
    }));
    this.grid.replaceChildren(fragment);
  }

  /** Draws the actor or object that occupies a map tile. */
  private thingAt(floor: Floor, position: Position, requiredLeft: number): HTMLElement | null {
    if (samePosition(floor.player, position)) {
      return marker('player', 'You', 'hero');
    }
    const placed = floor.enemies.find((e) => samePosition(e.position, position));
    if (placed) {
      return enemyMarker(placed);
    }
    const door = floor.doors.find((d) => samePosition(d.position, position));
    if (door) {
      return door.open ? marker('door door-open', 'Open door', 'gateOpen') : marker('door', 'Locked door', 'gateClosed');
    }
    if (floor.chests.some((chest) => samePosition(chest.position, position))) {
      return marker('chest', 'Locked chest', 'chest');
    }
    if (samePosition(floor.exit, position)) {
      return exitMarker(floor.requiredEnemyTotal, requiredLeft);
    }
    if (samePosition(floor.entrance, position)) {
      return marker('entrance', 'Entrance');
    }
    return null;
  }

  private updateCamera(): void {
    if (!this.floor) {
      return;
    }
    const half = this.tileSize / 2;
    const player = this.floor.player;
    const center = this.opponent ? { x: (player.x + this.opponent.x) / 2, y: (player.y + this.opponent.y) / 2 } : player;
    const x = cameraOffset(
      center.x * this.tileSize + half,
      this.floor.width * this.tileSize,
      this.root.clientWidth - this.coveredRight(),
      this.powerupSlot.querySelector('button:not([hidden])') ? this.leftInset : 0,
    );
    const y = cameraOffset(center.y * this.tileSize + half, this.floor.height * this.tileSize, this.root.clientHeight);
    this.grid.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
}

/** Gives the exit a visible progress counter and its current state. */
function exitMarker(total: number, remaining: number): HTMLElement {
  const defeated = total - remaining;
  const open = remaining === 0;
  const title = `Exit ${open ? 'open' : 'locked'}. ${defeated} of ${total} required enemies defeated.`;
  const exit = marker(open ? 'exit exit-open' : 'exit exit-locked', title, 'exitBeacon');
  const count = document.createElement('span');
  count.className = 'exit-progress';
  count.textContent = open ? `${defeated}/${total} · OPEN` : `${defeated}/${total}`;
  exit.append(count);
  return exit;
}

/** Uses a distinct sprite for review encounters even when they share an enemy definition. */
function enemyMarker({ enemy, role }: FloorEnemy): HTMLElement {
  const sprite = Object.hasOwn(enemyArt, enemy.sprite) ? enemy.sprite as keyof typeof enemyArt : 'imp';
  const name = role === 'review' ? 'Review wisp' : `${enemy.name} (${role})`;
  const markerElement = marker(`enemy role-${role} tier-${enemy.tier}`, name, role === 'review' ? 'wisp' : sprite);
  const health = document.createElement('span');
  health.className = 'enemy-health';
  health.textContent = `${enemy.hitsRemaining}/${enemy.hits}`;
  health.setAttribute('aria-label', `${enemy.hitsRemaining} of ${enemy.hits} hits remaining`);
  markerElement.append(health);
  return markerElement;
}

/** Gives each tile object a visible image and a text name for its tooltip. */
function marker(classes: string, title: string, art?: ArtKey): HTMLElement {
  const element = document.createElement('div');
  element.className = `thing ${classes}`;
  element.title = title;
  if (art) paint(element, art);
  return element;
}
