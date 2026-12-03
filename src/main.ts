/**
 * Browser entry point: the title, dungeon, and run summary screens around one
 * Run (src/gameplay/run.ts). Display and input only; the rules live in src/gameplay and src/learning.
 * Questions open over the map with the reusable src/ui/questionView.ts.
 */
import { MIN_TAP_TARGET_PX, XP_PER_LEVEL } from './config.ts';
import { SAMPLE_SET } from './data/sampleSet.ts';
import { keyToDirection, tapToDirection } from './gameplay/input.ts';
import { Run, type RunMode } from './gameplay/run.ts';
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
const sprintButton = getElement<HTMLButtonElement>('start-sprint');
const endlessButton = getElement<HTMLButtonElement>('start-endless');
const endButton = getElement<HTMLButtonElement>('end-run');
const backButton = getElement<HTMLButtonElement>('back-to-title');
const message = getElement('message');
const overlay = getElement('question-overlay');

let run: Run | null = null;
let cancelQuestionView: (() => void) | null = null;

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

/** Switches between the title, dungeon and summary screens. */
function showScreen(screen: HTMLElement): void {
  for (const each of [titleScreen, dungeonScreen, summaryScreen]) {
    each.hidden = each !== screen;
  }
}

/** Starts a fresh study sprint or endless run from the title screen. */
function startRun(mode: RunMode): void {
  run = new Run({ mode });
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
  cancelQuestionView = askQuestion(overlay, active.session, (final) => {
    cancelQuestionView = null;
    const outcome = active.answer(final.correct);
    message.textContent = describeOutcome(outcome, active.player);
    refresh(active);
    if (active.status !== 'playing') {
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
  const total = active.totalFloors === null ? '' : ` / ${active.totalFloors}`;
  getElement('hud-floor').textContent = `Floor ${active.floorNumber}${total}${boss}`;
  getElement('hud-streak').textContent = `Streak ${player.streak}${player.shieldActive ? ' (shield)' : ''}`;
  view.render(active.floor);
}

/** Closes the question overlay and reports the run's result and statistics. */
function showSummary(finished: Run): void {
  cancelQuestionView?.();
  cancelQuestionView = null;
  overlay.replaceChildren();
  overlay.hidden = true;
  const summary = finished.summary;
  getElement('summary-title').textContent = summary.won ? 'Victory!' : summary.status === 'lost' ? 'Game over' : 'Run ended';
  getElement('summary-message').textContent = message.textContent;
  const floorCount = summary.totalFloors === null
    ? String(summary.floorsCleared)
    : `${summary.floorsCleared} / ${summary.totalFloors}`;
  const rows: [string, string][] = [
    ['Floors cleared', floorCount],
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

sprintButton.addEventListener('click', () => startRun('sprint'));
endlessButton.addEventListener('click', () => startRun('endless'));
endButton.addEventListener('click', () => {
  if (run?.status !== 'playing') return;
  run.end();
  message.textContent = '';
  showSummary(run);
});
backButton.addEventListener('click', () => {
  run = null;
  showScreen(titleScreen);
  sprintButton.focus();
});

document.getElementById('app')?.style.setProperty('--min-tap', `${MIN_TAP_TARGET_PX}px`);
getElement('set-name').textContent = `Question set: ${SAMPLE_SET.name}`;
sprintButton.focus();
