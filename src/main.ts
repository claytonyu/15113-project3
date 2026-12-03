/**
 * Browser entry point: the title, dungeon, and run summary screens around one
 * Run (src/gameplay/run.ts). Display and input only; the rules live in src/gameplay and src/learning.
 * Questions open over the map with the reusable src/ui/questionView.ts.
 */
import { MIN_TAP_TARGET_PX, XP_PER_LEVEL } from './config.ts';
import { SAMPLE_SET } from './data/sampleSet.ts';
import { keyToDirection, tapToDirection } from './gameplay/input.ts';
import { Run, type AnswerOutcome, type FloorOffset, type RunMode } from './gameplay/run.ts';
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
const debugToggle = getElement<HTMLInputElement>('debug-mode');
const debugFloorControls = getElement('debug-floor-controls');
const floorUp = getElement<HTMLButtonElement>('floor-up');
const floorDown = getElement<HTMLButtonElement>('floor-down');
const floorLimit = getElement('debug-floor-limit');
const debugAnswerControls = getElement('debug-answer-controls');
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
  run = new Run({ mode, debug: debugToggle.checked });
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
    showAnswerOutcome(active, active.answer(final.correct));
  });
}

/** Removes the old prompt before showing a new one or leaving the floor. */
function closeQuestion(): void {
  cancelQuestionView?.();
  cancelQuestionView = null;
  overlay.replaceChildren();
  overlay.hidden = true;
}

/** Shows the result of a confirmed or simulated answer. */
function showAnswerOutcome(active: Run, outcome: AnswerOutcome): void {
  message.textContent = describeOutcome(outcome, active.player);
  refresh(active);
  if (active.status !== 'playing') {
    showSummary(active);
    return;
  }
  closeQuestion();
  if (active.pending) ask(active);
}

/** Enters the adjacent floor and reopens any interaction waiting there. */
function debugMoveFloor(direction: FloorOffset): void {
  if (!run?.debugMoveFloor(direction)) return;
  closeQuestion();
  message.textContent = `Entered floor ${run.floorNumber}.`;
  refresh(run);
  if (run.pending) ask(run);
}

/** Applies one simulated answer to the current question. */
function simulateAnswer(correct: boolean): void {
  if (!run) return;
  const outcome = run.debugAnswer(correct);
  if (outcome) showAnswerOutcome(run, outcome);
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
  refreshDebugControls(active);
  view.render(active.floor);
}

/** Shows floor limits and exposes simulated answers while a question is pending. */
function refreshDebugControls(active: Run): void {
  debugFloorControls.hidden = !active.debug;
  debugAnswerControls.hidden = !active.debug || !active.pending;
  if (!active.debug) return;
  const upBlock = active.debugFloorBlock(-1);
  const downBlock = active.debugFloorBlock(1);
  floorUp.disabled = upBlock !== null;
  floorDown.disabled = downBlock !== null;
  const reason = [upBlock, downBlock].filter(Boolean).join(' ');
  if (floorLimit.textContent !== reason) floorLimit.textContent = reason;
  floorLimit.hidden = reason === '';
}

/** Closes the question overlay and reports the run's result and statistics. */
function showSummary(finished: Run): void {
  closeQuestion();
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
floorUp.addEventListener('click', () => debugMoveFloor(-1));
floorDown.addEventListener('click', () => debugMoveFloor(1));
getElement('simulate-correct').addEventListener('click', () => simulateAnswer(true));
getElement('simulate-wrong').addEventListener('click', () => simulateAnswer(false));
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
