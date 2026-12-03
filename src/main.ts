/**
 * Browser entry point for the dungeon screens and local persistence.
 * Gameplay and learning rules live in src/gameplay and src/learning.
 * Questions open over the map with the reusable src/ui/questionView.ts.
 */
import { DOUBLE_DOWN_KEY, MIN_TAP_TARGET_PX, POWERUP_DEFINITIONS, XP_PER_LEVEL } from './config.ts';
import { SAMPLE_SET } from './data/sampleSet.ts';
import { keyToDirection, tapToDirection } from './gameplay/input.ts';
import { Run, type AnswerOutcome, type FloorOffset, type RunMode } from './gameplay/run.ts';
import type { RunCheckpoint } from './gameplay/runCheckpoint.ts';
import type { ReviewRun } from './learning/reviewRun.ts';
import type { SetStats } from './learning/stats.ts';
import type { Direction } from './model/floor.ts';
import type { QuestionSet } from './model/question.ts';
import { openBrowserStorage } from './persistence/storage.ts';
import { describeOutcome, exitLockedText, formatHp } from './ui/feedback.ts';
import { MapView } from './ui/mapView.ts';
import { askQuestion } from './ui/questionView.ts';
import { renderStats } from './ui/statsView.ts';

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
const reviewScreen = getElement('review-screen');
const statsScreen = getElement('stats-screen');
const statsSetPicker = getElement<HTMLSelectElement>('stats-set');
const statsButton = getElement<HTMLButtonElement>('open-stats');
const sprintButton = getElement<HTMLButtonElement>('start-sprint');
const endlessButton = getElement<HTMLButtonElement>('start-endless');
const resumeButtons = {
  sprint: getElement<HTMLButtonElement>('resume-sprint'),
  endless: getElement<HTMLButtonElement>('resume-endless'),
};
const modeNames = { sprint: 'study sprint', endless: 'endless run' };
const pauseButton = getElement<HTMLButtonElement>('pause-run');
const endButton = getElement<HTMLButtonElement>('end-run');
const debugToggle = getElement<HTMLInputElement>('debug-mode');
const debugFloorControls = getElement('debug-floor-controls');
const floorUp = getElement<HTMLButtonElement>('floor-up');
const floorDown = getElement<HTMLButtonElement>('floor-down');
const floorLimit = getElement('debug-floor-limit');
const debugAnswerControls = getElement('debug-answer-controls');
const backButton = getElement<HTMLButtonElement>('back-to-title');
const startReviewButton = getElement<HTMLButtonElement>('start-review');
const leaveReviewButton = getElement<HTMLButtonElement>('leave-review');
const nextFightQuestion = getElement<HTMLButtonElement>('next-fight-question');
const reviewPrompt = getElement('review-question');
const reviewProgress = getElement('review-progress');
const reviewDebug = getElement('review-debug-controls');
const message = getElement('message');
const overlay = getElement('question-overlay');
const storage = openBrowserStorage();

let run: Run | null = null;
let cancelQuestionView: (() => void) | null = null;
let activeReview: ReviewRun | null = null;
let cancelReviewView: (() => void) | null = null;
let questionSets: QuestionSet[] = [];
let selectedSets: QuestionSet[] = [];
const statsBySet = new Map<string, SetStats>();
let hasCheckpoint = false;

const view = new MapView(getElement('map'), (tile) => {
  const active = movableRun();
  const direction = active && tapToDirection(active.floor.player, tile);
  if (active && direction) {
    step(active, direction);
  }
});
const doubleDownButton = makePowerupButton(toggleDoubleDown);
const potionButton = makePowerupButton(usePotion);

/** Adds a powerup button to the overlay on the map's left edge. */
function makePowerupButton(onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.hidden = true;
  button.addEventListener('click', onClick);
  view.powerupSlot.append(button);
  return button;
}

/** The run, if the player may move now: it is still going and no question is open. */
function movableRun(): Run | null {
  return run && run.status === 'playing' && !run.pending ? run : null;
}

/** Switches between the game's screens. */
function showScreen(screen: HTMLElement): void {
  for (const each of [titleScreen, dungeonScreen, summaryScreen, reviewScreen, statsScreen]) {
    each.hidden = each !== screen;
  }
}

/** Applies the library's saved selection to new runs and the available statistics. */
function refreshQuestionSets(): void {
  const library = storage.loadQuestionLibrary();
  questionSets = library.sets;
  const selectedIds = new Set(library.selectedIds);
  selectedSets = questionSets.filter(({ id }) => selectedIds.has(id));
  const canStart = selectedSets.length > 0;
  getElement('chosen-sets').textContent = canStart
    ? `Selected sets: ${selectedSets.map(({ name }) => name).join(', ')}`
    : 'Select at least one set with flashcards to start a new run.';
  sprintButton.disabled = endlessButton.disabled = !canStart;
  statsButton.disabled = questionSets.length === 0;
  const statsSetId = statsSetPicker.value || selectedSets[0]?.id;
  statsSetPicker.replaceChildren(...questionSets.map((set) => new Option(set.name, set.id)));
  if (statsSetId && questionSets.some(({ id }) => id === statsSetId)) statsSetPicker.value = statsSetId;
}

/** Resolves the original card pool, including checkpoints written before snapshots. */
function savedQuestionSets(checkpoint: RunCheckpoint): QuestionSet[] {
  if (checkpoint.questionSets) return checkpoint.questionSets;
  const set = questionSets.find(({ id }) => id === (checkpoint.setId ?? SAMPLE_SET.id));
  return set?.questions.length ? [set] : [];
}

/** Loads saved progress once per set and keeps it available for this page. */
function learningStats(setId: string): SetStats {
  const stats = statsBySet.get(setId) ?? storage.loadStats(setId);
  statsBySet.set(setId, stats);
  return stats;
}

/** Reports failed writes without interrupting play. */
function reportSaveFailure(text: string): void {
  for (const id of ['title-save-status', 'run-save-status']) {
    const status = getElement(id);
    status.textContent = text;
    status.hidden = false;
  }
}

/** Updates per-mode resume actions with the saved entrance floor. */
function refreshResumeButtons(): void {
  for (const mode of ['sprint', 'endless'] as const) {
    const saved = debugToggle.checked ? null : storage.loadCheckpoint(mode);
    const button = resumeButtons[mode];
    button.hidden = !saved;
    if (saved) {
      const sets = savedQuestionSets(saved);
      const label = sets.length > 1 ? `${sets.length} sets` : sets[0]?.name ?? 'Set unavailable';
      button.textContent = `Resume ${modeNames[mode]} · Floor ${saved.floorNumber} · ${label}`;
    }
  }
  const hide = resumeButtons.sprint.hidden && resumeButtons.endless.hidden;
  getElement('resume-buttons').hidden = hide;
  getElement('resume-help').hidden = hide;
}

/** Returns to the title, leaving any saved checkpoint available for resume. */
function showTitle(): void {
  run = null;
  refreshResumeButtons();
  showScreen(titleScreen);
  (sprintButton.disabled ? getElement('manage-sets') : sprintButton).focus();
}

/** Starts fresh after asking before an existing checkpoint would be replaced. */
function startRun(mode: RunMode): void {
  refreshQuestionSets();
  if (selectedSets.length === 0) return;
  if (!debugToggle.checked && storage.loadCheckpoint(mode)
    && !window.confirm(`Starting a new ${modeNames[mode]} replaces the saved one. Start a new run?`)) return;
  openRun(mode, selectedSets);
}

/** Opens the chosen checkpoint if it is still available. */
function resumeRun(mode: RunMode): void {
  const saved = debugToggle.checked ? null : storage.loadCheckpoint(mode);
  if (!saved) {
    refreshResumeButtons();
    return;
  }
  const sets = savedQuestionSets(saved);
  if (sets.length === 0) {
    reportSaveFailure('The question set for this saved run is unavailable.');
    return;
  }
  openRun(mode, sets, saved);
}

/** Wires persistence only for normal runs, including their review sessions. */
function openRun(mode: RunMode, questionSets: QuestionSet[], checkpoint?: RunCheckpoint): void {
  const debug = debugToggle.checked;
  hasCheckpoint = checkpoint !== undefined;
  run = debug ? new Run({ mode, debug, questionSets }) : new Run({
    mode, checkpoint, questionSets,
    statsBySet: new Map(questionSets.map(({ id }) => [id, learningStats(id)])),
    onProgress: (progress, setId) => {
      if (!storage.saveStats(setId, progress)) reportSaveFailure('Learning progress could not be saved in this browser.');
    },
    onCheckpoint: (mode, saved) => {
      const written = storage.saveCheckpoint(mode, saved);
      hasCheckpoint = saved !== null && written;
      if (!written) reportSaveFailure(saved ? 'This floor could not be saved.' : 'The saved run could not be removed.');
    },
  });
  nextFightQuestion.hidden = true;
  overlay.hidden = true;
  message.textContent = checkpoint
    ? `Resumed at the entrance to floor ${checkpoint.floorNumber}.`
    : 'Defeat the red enemies, then take the green exit.';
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
  } else if (result.type === 'chest') {
    message.textContent = 'A locked chest. Answer to open it.';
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
  nextFightQuestion.hidden = true;
  overlay.hidden = false;
  cancelQuestionView = askQuestion(
    overlay,
    active.session,
    (final) => showAnswerOutcome(active, active.answer(final.correct)),
    () => {
      const pool = active.reviewEnemyQuestions;
      return active.session.next(pool, pool !== undefined);
    },
  );
  refreshPowerups(active);
  refreshDebugControls(active);
}

/** Removes the old prompt before showing a new one or leaving the floor. */
function closeQuestion(): void {
  nextFightQuestion.hidden = true;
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
  if (active.pending?.kind === 'fight' && active.player.inventory.length > 0) {
    nextFightQuestion.hidden = false;
    nextFightQuestion.focus();
  } else if (active.pending) {
    ask(active);
  }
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
  pauseButton.hidden = active.debug || !hasCheckpoint;
  refreshDebugControls(active);
  refreshPowerups(active);
  view.render(active.floor);
}

/** Shows floor limits and exposes simulated answers while a question is pending. */
function refreshDebugControls(active: Run): void {
  debugFloorControls.hidden = !active.debug;
  debugAnswerControls.hidden = !active.debug || !active.session.current;
  if (!active.debug) return;
  const upBlock = active.debugFloorBlock(-1);
  const downBlock = active.debugFloorBlock(1);
  floorUp.disabled = upBlock !== null;
  floorDown.disabled = downBlock !== null;
  const reason = [upBlock, downBlock].filter(Boolean).join(' ');
  if (floorLimit.textContent !== reason) floorLimit.textContent = reason;
  floorLimit.hidden = reason === '';
}

/** Updates powerup counts, availability, and the armed indicator. */
function refreshPowerups(active: Run): void {
  const { player, session } = active;
  const doubleDown = POWERUP_DEFINITIONS.double_down;
  const potion = POWERUP_DEFINITIONS.healing_potion;
  const doubleDownCount = player.countPowerups(doubleDown.id);
  const potionCount = player.countPowerups(potion.id);
  doubleDownButton.hidden = doubleDownCount === 0;
  potionButton.hidden = potionCount === 0;
  doubleDownButton.textContent = `${doubleDown.name} ×${doubleDownCount}${player.doubleDownArmed ? ' • Armed' : ''}`;
  doubleDownButton.setAttribute('aria-pressed', String(player.doubleDownArmed));
  doubleDownButton.title = `Toggle double-down (${DOUBLE_DOWN_KEY.toUpperCase()})`;
  potionButton.textContent = `${potion.name} ×${potionCount}`;
  doubleDownButton.disabled = potionButton.disabled = session.current !== null;
}

/** Toggles double-down with the map control or keyboard shortcut. */
function toggleDoubleDown(): void {
  if (!run || run.toggleDoubleDown() === null) return;
  refreshPowerups(run);
}

/** Spends a potion, if available, and reports HP restored. */
function usePotion(): void {
  if (!run) return;
  const healed = run.useHealingPotion();
  if (healed === null) return;
  message.textContent = `Healing potion restored ${formatHp(healed)} HP.`;
  refresh(run);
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
  startReviewButton.hidden = !finished.canReview;
  (startReviewButton.hidden ? backButton : startReviewButton).focus();
}

/** Opens the next missed card, or shows completion when all cards are mastered. */
function showReviewQuestion(review: ReviewRun): void {
  const remaining = review.remainingQuestions;
  reviewDebug.hidden = !run?.debug || review.complete;
  if (review.complete) {
    reviewProgress.textContent = 'Review complete!';
    leaveReviewButton.focus();
    return;
  }
  reviewProgress.textContent = `Cards left: ${remaining.length}`;
  cancelReviewView = askQuestion(reviewPrompt, review.session, ({ questionId, correct }) => {
    review.answer(questionId, correct);
    showReviewQuestion(review);
  }, () => review.session.next(remaining));
}

/** Applies a debug review answer without changing the learning log. */
function simulateReviewAnswer(correct: boolean): void {
  const review = activeReview;
  const question = review?.session.current?.question;
  if (!run?.debug || !review || !question) return;
  cancelReviewView?.();
  reviewPrompt.replaceChildren();
  review.session.cancel();
  review.answer(question.id, correct);
  showReviewQuestion(review);
}

document.addEventListener('keydown', (event) => {
  // Leave browser shortcuts (Ctrl/Cmd + key) alone.
  if (dungeonScreen.hidden || event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  if (event.key.toLowerCase() === DOUBLE_DOWN_KEY && !run?.session.current) {
    if (!event.repeat) toggleDoubleDown();
    return;
  }
  const active = movableRun();
  if (!active) return;
  const direction = keyToDirection(event.key);
  if (direction) {
    // Stops arrow keys from scrolling the page.
    event.preventDefault();
    step(active, direction);
  }
});

sprintButton.addEventListener('click', () => startRun('sprint'));
endlessButton.addEventListener('click', () => startRun('endless'));
resumeButtons.sprint.addEventListener('click', () => resumeRun('sprint'));
resumeButtons.endless.addEventListener('click', () => resumeRun('endless'));
debugToggle.addEventListener('change', refreshResumeButtons);
/** Displays the history of a source set independently of the active run selection. */
function showSelectedStats(): void {
  const set = questionSets.find(({ id }) => id === statsSetPicker.value);
  if (!set) return;
  renderStats(getElement('statistics'), set, learningStats(set.id));
}

statsSetPicker.addEventListener('change', showSelectedStats);
statsButton.addEventListener('click', () => {
  showSelectedStats();
  showScreen(statsScreen);
  getElement('leave-stats').focus();
});
getElement('leave-stats').addEventListener('click', showTitle);
pauseButton.addEventListener('click', () => {
  if (!run || run.debug || !hasCheckpoint || run.status !== 'playing') return;
  if (!window.confirm('Pause this run? You’ll resume from the entrance to this floor.')) return;
  closeQuestion();
  run.session.cancel();
  showTitle();
});
floorUp.addEventListener('click', () => debugMoveFloor(-1));
floorDown.addEventListener('click', () => debugMoveFloor(1));
getElement('simulate-correct').addEventListener('click', () => simulateAnswer(true));
getElement('simulate-wrong').addEventListener('click', () => simulateAnswer(false));
nextFightQuestion.addEventListener('click', () => {
  if (run?.pending && !run.session.current) ask(run);
});
startReviewButton.addEventListener('click', () => {
  activeReview = run?.startReview() ?? null;
  if (!activeReview) return;
  showScreen(reviewScreen);
  showReviewQuestion(activeReview);
});
leaveReviewButton.addEventListener('click', () => {
  cancelReviewView?.();
  cancelReviewView = null;
  activeReview?.session.cancel();
  activeReview = null;
  reviewPrompt.replaceChildren();
  if (run) showSummary(run);
});
getElement('review-simulate-correct').addEventListener('click', () => simulateReviewAnswer(true));
getElement('review-simulate-wrong').addEventListener('click', () => simulateReviewAnswer(false));
endButton.addEventListener('click', () => {
  if (run?.status !== 'playing') return;
  run.end();
  message.textContent = '';
  showSummary(run);
});
backButton.addEventListener('click', showTitle);

document.getElementById('app')?.style.setProperty('--min-tap', `${MIN_TAP_TARGET_PX}px`);
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  refreshQuestionSets();
  refreshResumeButtons();
});
refreshQuestionSets();
showTitle();
