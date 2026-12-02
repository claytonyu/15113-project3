/**
 * Dev page for trying the map with keyboard and tap movement (map.html).
 * There is no quiz or combat here: bumping an enemy defeats it and bumping a
 * door unlocks it at once, so every floor can be walked end to end.
 */
import { BOSS_FLOORS, ENEMY_LEGEND, NORMAL_FLOORS } from '../data/floors.ts';
import { keyToDirection, tapToDirection } from '../gameplay/input.ts';
import { defeatEnemy, movePlayer, unlockDoor } from '../gameplay/movement.ts';
import { parseFloor, type Direction, type Floor } from '../model/floor.ts';
import { MapView } from '../ui/mapView.ts';

const definitions = [...NORMAL_FLOORS, ...BOSS_FLOORS];

/** Looks up an element from map.html, failing loudly if the page and code disagree. */
function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id} in map.html`);
  }
  return element as T;
}

let floor: Floor;
const picker = getElement<HTMLSelectElement>('floor-picker');
const status = getElement('status');
const view = new MapView(getElement('map'), (tile) => {
  const direction = tapToDirection(floor.player, tile);
  if (direction) {
    step(direction);
  }
});

function load(index: number): void {
  // Wraps so walking out of the last floor starts again at the first.
  const wrapped = index % definitions.length;
  picker.value = String(wrapped);
  floor = parseFloor(definitions[wrapped]!, ENEMY_LEGEND);
  status.textContent = `Loaded ${floor.id}${floor.isBossFloor ? ' (boss floor)' : ''}.`;
  view.render(floor);
}

/** Moves once and resolves the interaction immediately, standing in for the quiz. */
function step(direction: Direction): void {
  const result = movePlayer(floor, direction);
  switch (result.type) {
    case 'moved':
    case 'blocked':
      status.textContent = result.type === 'moved' ? `Moved ${direction}.` : 'Blocked.';
      break;
    case 'enemy':
      defeatEnemy(floor, result.enemy);
      status.textContent = `Defeated ${result.enemy.enemy.name} (${result.enemy.role}).`;
      break;
    case 'door':
      unlockDoor(result.door);
      status.textContent = 'Unlocked the door.';
      break;
    case 'exitLocked':
      status.textContent = `The exit is locked: ${result.mainEnemiesLeft} main enemies left.`;
      break;
    case 'exit':
      load(Number(picker.value) + 1);
      return;
  }
  view.render(floor);
}

definitions.forEach((definition, i) => picker.add(new Option(definition.id, String(i))));
picker.addEventListener('change', () => load(Number(picker.value)));

document.addEventListener('keydown', (event) => {
  // Leave keys alone while the floor picker has focus, so it stays usable.
  if (event.target === picker) {
    return;
  }
  const direction = keyToDirection(event.key);
  if (direction) {
    // Stops arrow keys from scrolling the page.
    event.preventDefault();
    step(direction);
  }
});

load(0);
