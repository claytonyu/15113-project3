/**
 * Browser entry point: the title, dungeon, and run summary screens around one
 * Run (src/gameplay/run.ts). Display and input only; the rules live in src/gameplay and src/learning.
 * Questions open over the map with the reusable src/ui/questionView.ts.
 */
import { MIN_TAP_TARGET_PX, XP_PER_LEVEL } from './config.ts';
import { SAMPLE_SET } from './data/sampleSet.ts';
import { keyToDirection, tapToDirection } from './gameplay/input.ts';
import { Run } from './gameplay/run.ts';
import type { Direction } from './model/floor.ts';
import { describeOutcome, exitLockedText, formatHp } from './ui/feedback.ts';
import { MapView } from './ui/mapView.ts';
import { askQuestion } from './ui/questionView.ts';

/** Looks up an element from index.html, failing loudly if the page and code disagree. */
function getElement<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id} in index.html`);
  }
  return element as T;
}

const titleScreen = getElement('title-screen');
const dungeonScreen = getElement('dungeon-screen');
const summaryScreen = getElement('summary-screen');
const startButton = getElement<HTMLButtonElement>('start-sprint');
const backButton = getElement<HTMLButtonElement>('back-to-title');
const message = getElement('message');
const overlay = getElement('question-overlay');

let run: Run | null = null;

const view = new MapView(getElement('map'), (tile) => {
  const active = movableRun();
  const direction = active && tapToDirection(active.floor.player, tile);
  if (active && direction) {
    step(active, direction);
  }
});

/** The run, if the player may move now: it is still going and no question is open. */
function movableRun(): Run | null {
  return run && run.status === 'playing' && !run.pending ? run : null;
}

function showScreen(screen: HTMLElement): void {
  for (const each of [titleScreen, dungeonScreen, summaryScreen]) {
    each.hidden = each !== screen;
  }
}

function startSprint(): void {
  run = new Run();
  overlay.hidden = true;
  message.textContent = 'Defeat the red enemies, then take the green exit.';
  showScreen(dungeonScreen);
  refresh(run);
}

/** Moves one step and opens a question if the step bumped into something. */
function step(active: Run, direction: Direction): void {
  const result = active.move(direction);
  if (result.type === 'exitLocked') {
    message.textContent = exitLockedText(result.mainEnemiesLeft);
  } else if (result.type === 'enemy') {
    const { enemy } = result.enemy;
    message.textContent = `${enemy.name} attacks! ${enemy.hitsRemaining} ${enemy.hitsRemaining === 1 ? 'hit' : 'hits'} to defeat it.`;
  } else if (result.type === 'door') {
    message.textContent = 'A locked door. Answer to open it.';
  } else if (result.type === 'exit') {
    message.textContent = 'The exit. Answer to leave the floor.';
  } else if (result.type === 'moved') {
    message.textContent = '';
  }
  refresh(active);
  if (active.pending) {
    ask(active);
  }
}

/** Asks one question for the pending interaction, then keeps asking while a fight goes on. */
function ask(active: Run): void {
  overlay.hidden = false;
  askQuestion(overlay, active.session, (final) => {
    const outcome = active.answer(final.correct);
    message.textContent = describeOutcome(outcome, active.player);
    refresh(active);
    if (active.status !== 'playing') {
      overlay.hidden = true;
      showSummary(active);
    } else if (active.pending) {
      ask(active);
    } else {
      overlay.hidden = true;
    }
  });
}

/** Redraws the HUD and the map. */
function refresh(active: Run): void {
  const { player } = active;
  getElement('hud-hp').textContent = `HP ${formatHp(player.hp)} / ${formatHp(player.maxHp)}`;
  getElement('hud-level').textContent = `Level ${player.level}`;
  getElement('hud-xp').textContent = `XP ${player.xp % XP_PER_LEVEL} / ${XP_PER_LEVEL}`;
  const boss = active.floor.isBossFloor ? ' (boss)' : '';
  getElement('hud-floor').textContent = `Floor ${active.floorNumber} / ${active.floors.length}${boss}`;
  getElement('hud-streak').textContent = `Streak ${player.streak}${player.shieldActive ? ' (shield)' : ''}`;
  view.render(active.floor);
}

function showSummary(finished: Run): void {
  const summary = finished.summary;
  getElement('summary-title').textContent = summary.won ? 'Victory!' : 'Game over';
  getElement('summary-message').textContent = message.textContent;
  const rows: [string, string][] = [
    ['Floors cleared', `${summary.floorsCleared} / ${summary.totalFloors}`],
    ['Questions answered', String(summary.questionsAnswered)],
    ['Correct answers', String(summary.correctCount)],
    ['Accuracy', `${Math.round(summary.accuracy * 100)}%`],
    ['Level reached', String(summary.level)],
  ];
  getElement('summary-stats').replaceChildren(
    ...rows.flatMap(([label, value]) => {
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      return [term, detail];
    }),
  );
  showScreen(summaryScreen);
  backButton.focus();
}

document.addEventListener('keydown', (event) => {
  const active = movableRun();
  // Leave browser shortcuts (Ctrl/Cmd + key) alone.
  if (!active || dungeonScreen.hidden || event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  const direction = keyToDirection(event.key);
  if (direction) {
    // Stops arrow keys from scrolling the page.
    event.preventDefault();
    step(active, direction);
  }
});

startButton.addEventListener('click', startSprint);
backButton.addEventListener('click', () => {
  run = null;
  showScreen(titleScreen);
  startButton.focus();
});

document.getElementById('app')?.style.setProperty('--min-tap', `${MIN_TAP_TARGET_PX}px`);
getElement('set-name').textContent = `Question set: ${SAMPLE_SET.name}`;
startButton.focus();
