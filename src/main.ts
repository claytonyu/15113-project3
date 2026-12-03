/**
 * Browser entry point for the dungeon screens and local persistence.
 * Gameplay and learning rules live in src/gameplay and src/learning.
 * Questions use the reusable question view alongside the playfield.
 */
import { BOSS_FLOOR_INTERVAL, DOUBLE_DOWN_KEY, MIN_TAP_TARGET_PX, POWERUP_DEFINITIONS, SPRINT_FLOORS, XP_PER_LEVEL } from './config.ts';
import { SAMPLE_SET, loadBundledQuestionSets } from './data/sampleSet.ts';
import { keyToDirection, tapToDirection } from './gameplay/input.ts';
import { countMainEnemiesLeft } from './gameplay/movement.ts';
import type { Player } from './gameplay/player.ts';
import { Run, type AnswerOutcome, type FloorOffset, type Interaction, type RunMode } from './gameplay/run.ts';
import type { RunCheckpoint } from './gameplay/runCheckpoint.ts';
import type { ReviewRun } from './learning/reviewRun.ts';
import type { SetStats } from './learning/stats.ts';
import type { Direction } from './model/floor.ts';
import type { QuestionSet } from './model/question.ts';
import { openBrowserStorage } from './persistence/storage.ts';
import { Announcements } from './ui/announcements.ts';
import { describeOutcome, exitLockedText, formatHp } from './ui/feedback.ts';
import { MapView } from './ui/mapView.ts';
import { askQuestion } from './ui/questionView.ts';
import { renderStats } from './ui/statsView.ts';
import { paint, type ArtKey } from './ui/skin/assets.ts';
import { challengeCue, GameCues, outcomeCue } from './ui/skin/cues.ts';
import { combatImpacts, healthPopup } from './ui/skin/impacts.ts';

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
const debugModeIndicator = getElement('debug-mode-indicator');
const debugFloorControls = getElement('debug-floor-controls');
const floorUp = getElement<HTMLButtonElement>('floor-up');
const floorDown = getElement<HTMLButtonElement>('floor-down');
const floorLimit = getElement('debug-floor-limit');
const debugAnswerControls = getElement('debug-answer-controls');
const simulateCorrect = getElement<HTMLButtonElement>('simulate-correct');
const simulateWrong = getElement<HTMLButtonElement>('simulate-wrong');
const backButton = getElement<HTMLButtonElement>('back-to-title');
const startReviewButton = getElement<HTMLButtonElement>('start-review');
const leaveReviewButton = getElement<HTMLButtonElement>('leave-review');
const nextFightQuestion = getElement<HTMLButtonElement>('next-fight-question');
const reviewPrompt = getElement('review-question');
const reviewProgress = getElement('review-progress');
const reviewDebug = getElement('review-debug-controls');
const message = getElement('message');
const overlay = getElement('question-overlay');
const questionPrompt = getElement('question-prompt');
const questionContext = getElement('question-context');
const encounterHealth = getElement('encounter-health');
const encounterFeedback = getElement('encounter-feedback');
const floorGoal = getElement('floor-goal');
const movementHint = getElement('movement-hint');
const announcements = new Announcements(getElement('dungeon-banner'), getElement('banner-title'), getElement('banner-detail'));
const soundButtons = [getElement<HTMLButtonElement>('title-sound'), getElement<HTMLButtonElement>('run-sound')];
const cues = new GameCues();
const storage = openBrowserStorage();

let run: Run | null = null;
let cancelQuestionView: (() => void) | null = null;
let activeReview: ReviewRun | null = null;
let cancelReviewView: (() => void) | null = null;
let questionSets: QuestionSet[] = [];
let selectedSets: QuestionSet[] = [];
const statsBySet = new Map<string, SetStats>();
let hasCheckpoint = false;
let debugModeEnabled = false;
let presentingOutcome = false;
const facedChallenges = new WeakSet<object>();
const HINT_KEY = 'dungeon-flashcards.first-encounter';
let firstEncounterComplete = readHint();

const view = new MapView(getElement('map'), (tile) => {
  const active = movableRun();
  const direction = active && tapToDirection(active.floor.player, tile);
  if (active && direction) {
    step(active, direction);
  }
});
view.watchCover(overlay);
const doubleDownButton = makePowerupButton('double-down', 'doubleDown', toggleDoubleDown);
const potionButton = makePowerupButton('healing-potion', 'healingPotion', usePotion);

/** Keeps the title and dungeon sound controls in sync. */
function updateSoundButtons(): void {
  for (const button of soundButtons) {
    button.setAttribute('aria-pressed', String(cues.enabled));
    button.querySelector('.btn-label')!.textContent = cues.enabled ? 'Sound on' : 'Sound off';
  }
}

/** Adds an icon-only powerup control to the map overlay. */
function makePowerupButton(icon: string, art: ArtKey, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `powerup-button powerup-button--${icon}`;
  button.hidden = true;
  const image = document.createElement('span');
  image.className = 'powerup-icon';
  paint(image, art);
  image.setAttribute('aria-hidden', 'true');
  const count = document.createElement('span');
  count.className = 'powerup-count';
  button.append(image, count);
  button.addEventListener('click', onClick);
  view.powerupSlot.append(button);
  return button;
}

/** The run, if the player may move now: it is still going and no question is open. */
function movableRun(): Run | null {
  return run && run.status === 'playing' && !run.pending && !presentingOutcome ? run : null;
}

/** Remembers the introduction across visits when local storage is available. */
function readHint(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === 'complete';
  } catch {
    return false;
  }
}

/** Keeps the movement hint up until the first real fight has finished. */
function finishHint(active: Run): void {
  if (firstEncounterComplete || active.debug) return;
  firstEncounterComplete = true;
  movementHint.hidden = true;
  try {
    localStorage.setItem(HINT_KEY, 'complete');
  } catch { /* The hint stays hidden for this visit. */ }
}

/** Switches between the game's screens and keeps dungeon music scoped to the map. */
function showScreen(screen: HTMLElement): void {
  if (screen !== dungeonScreen) {
    announcements.clear();
    cues.stopDungeonMusic();
  } else {
    cues.startDungeonMusic();
  }
  for (const each of [titleScreen, dungeonScreen, summaryScreen, reviewScreen, statsScreen]) {
    each.hidden = each !== screen;
  }
}

/** Matches the on-map exit counter with a plain-language next step. */
function floorObjective(active: Run): string {
  const remaining = countMainEnemiesLeft(active.floor);
  if (remaining === 0) return 'Exit open. Take the exit';
  return `Defeat ${remaining} marked ${remaining === 1 ? 'enemy' : 'enemies'} to open the exit`;
}

/** Shows the floor and its goal on entry, including the boss floor. */
function announceFloor(active: Run): void {
  const boss = active.floor.isBossFloor ? ' · Boss' : '';
  announcements.show('floor', `Floor ${active.floorNumber}${boss}`, floorObjective(active));
}

/** Applies the library's saved selection to new runs and the available statistics. */
function refreshQuestionSets(): void {
  const library = storage.loadQuestionLibrary();
  questionSets = library.sets;
  const selectedIds = new Set(library.selectedIds);
  selectedSets = questionSets.filter(({ id }) => selectedIds.has(id));
  const canStart = selectedSets.length > 0;
  const chosenSets = getElement('chosen-sets');
  chosenSets.classList.toggle('is-empty', !canStart);
  if (canStart) {
    const chips = selectedSets.map(({ name }) => {
      const chip = document.createElement('span');
      chip.className = 'set-chip';
      chip.textContent = name;
      return chip;
    });
    const list = document.createElement('span');
    list.className = 'set-chips';
    list.append(...chips);
    chosenSets.replaceChildren('Playing from ', list);
  } else {
    chosenSets.textContent = 'Select at least one set with flashcards to start a new run.';
  }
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
    const saved = debugModeEnabled ? null : storage.loadCheckpoint(mode);
    const button = resumeButtons[mode];
    button.hidden = !saved;
    if (saved) {
      const sets = savedQuestionSets(saved);
      const label = sets.length > 1 ? `${sets.length} sets` : sets[0]?.name ?? 'Set unavailable';
      const from = sets.length > 0 ? ` with ${label}` : ' (set unavailable)';
      button.textContent = `Resume at floor ${saved.floorNumber}${from}`;
      button.setAttribute('aria-label', `Resume ${modeNames[mode]} at floor ${saved.floorNumber}${from}`);
    }
  }
  getElement('resume-help').hidden = resumeButtons.sprint.hidden && resumeButtons.endless.hidden;
}

/** Toggles debug mode from the title screen without exposing a menu control. */
function toggleDebugMode(): void {
  debugModeEnabled = !debugModeEnabled;
  debugModeIndicator.hidden = !debugModeEnabled;
  refreshResumeButtons();
}

/** Returns to the title, leaving any saved checkpoint available for resume. */
function showTitle(): void {
  run = null;
  refreshResumeButtons();
  showScreen(titleScreen);
  // The page moves focus here itself, so this focus does not open a doorway's gate.
  document.documentElement.classList.remove('tab-focus');
  (sprintButton.disabled ? getElement('manage-sets') : sprintButton).focus();
}
// Marks focus moved with Tab, so the title doorways open only for that focus.
document.addEventListener('keydown', (event) => {
  if (event.key === 'Tab') document.documentElement.classList.add('tab-focus');
});
document.addEventListener('pointerdown', () => document.documentElement.classList.remove('tab-focus'));

/** Starts fresh after asking before an existing checkpoint would be replaced. */
function startRun(mode: RunMode): void {
  refreshQuestionSets();
  if (selectedSets.length === 0) return;
  if (!debugModeEnabled && storage.loadCheckpoint(mode)
    && !window.confirm(`Starting a new ${modeNames[mode]} replaces the saved one. Start a new run?`)) return;
  openRun(mode, selectedSets);
}

/** Opens the chosen checkpoint if it is still available. */
function resumeRun(mode: RunMode): void {
  const saved = debugModeEnabled ? null : storage.loadCheckpoint(mode);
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
  const debug = debugModeEnabled;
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
  movementHint.hidden = firstEncounterComplete;
  message.textContent = checkpoint
    ? `Resumed at the entrance to floor ${checkpoint.floorNumber}.`
    : '';
  showScreen(dungeonScreen);
  refresh(run);
  announceFloor(run);
  dungeonScreen.focus({ preventScroll: true });
}

/** Moves one step and opens a question if the step bumped into something. */
function step(active: Run, direction: Direction): void {
  const result = active.move(direction);
  if (result.type === 'exitLocked') {
    message.textContent = exitLockedText(result.mainEnemiesLeft);
  } else if (result.type === 'enemy') {
    message.textContent = '';
  } else if (result.type === 'door') {
    message.textContent = 'A locked door. Answer to open it.';
  } else if (result.type === 'chest') {
    message.textContent = 'A locked chest. Answer to open it.';
  } else if (result.type === 'exit') {
    message.textContent = 'The exit. Answer to leave the floor.';
  } else if (result.type === 'moved') {
    cues.step();
    message.textContent = '';
  }
  refresh(active);
  if (active.pending) {
    encounterFeedback.textContent = '';
    playChallengeStart(active.pending);
    ask(active);
    if (active.pending.kind === 'fight') {
      const { enemy, role } = active.pending.target;
      const name = role === 'review' ? 'Review wisp' : enemy.name;
      const hits = enemy.hitsRemaining;
      announcements.show('battle', name, `${hits} ${hits === 1 ? 'hit' : 'hits'} to defeat`);
    }
  }
}

/** Plays the approach sound once per target within the current run. */
function playChallengeStart(interaction: Interaction): void {
  if (interaction.kind === 'exit') return;
  const target = interaction.kind === 'fight' ? interaction.target
    : interaction.kind === 'door' ? interaction.door : interaction.chest;
  if (facedChallenges.has(target)) return;
  facedChallenges.add(target);
  const cue = challengeCue(interaction.kind);
  if (cue) cues.emit(cue);
}

/** Updates the opponent's remaining hits beside the card. */
function showEnemyHealth(hits: number, maxHits: number): void {
  encounterHealth.hidden = false;
  encounterHealth.textContent = `Enemy health ${hits} / ${maxHits}`;
}

/** Asks one question for the pending interaction, then keeps asking while a fight goes on. */
function ask(active: Run): void {
  nextFightQuestion.hidden = true;
  overlay.hidden = false;
  const interaction = active.pending;
  questionContext.textContent = interaction?.kind === 'fight'
    ? interaction.target.role === 'review' ? 'Review wisp' : interaction.target.enemy.name
    : interaction?.kind === 'door' ? 'Locked door' : interaction?.kind === 'chest' ? 'Chest' : 'Floor exit';
  if (interaction?.kind === 'fight') showEnemyHealth(interaction.target.enemy.hitsRemaining, interaction.target.enemy.hits);
  else encounterHealth.hidden = true;
  view.focusEncounter(interaction?.kind === 'fight' ? interaction.target.position : undefined);
  cancelQuestionView = askQuestion(
    questionPrompt,
    active.session,
    (final) => resolveAnswer(active, final.correct),
    () => {
      const pool = active.reviewEnemyQuestions;
      return active.session.next(pool, pool !== undefined);
    },
  );
  questionPrompt.querySelector<HTMLElement>('.qv-options button')?.focus({ preventScroll: true });
  refreshPowerups(active);
  refreshDebugControls(active);
}

/** Removes the old prompt before showing a new one or leaving the floor. */
function closeQuestion(): void {
  nextFightQuestion.hidden = true;
  cancelQuestionView?.();
  cancelQuestionView = null;
  questionPrompt.replaceChildren();
  encounterFeedback.textContent = '';
  overlay.hidden = true;
  view.focusEncounter();
}

/** Resolves an answer once, then presents its recorded consequences. */
function resolveAnswer(active: Run, correct: boolean, simulate = false): void {
  if (presentingOutcome) return;
  const previousHp = active.player.hp;
  const previousFloor = active.floorNumber;
  announcements.clear('battle');
  const outcome = simulate ? active.debugAnswer(correct) : active.answer(correct);
  if (outcome) void showAnswerOutcome(active, outcome, previousHp, previousFloor);
}

const TERMINAL_IMPACT_HOLD_MS = 460;

/** Leaves the current sprites on the map until all strikes have reached their targets. */
async function showAnswerOutcome(active: Run, outcome: AnswerOutcome, previousHp: number, previousFloor: number): Promise<void> {
  cancelQuestionView?.();
  cancelQuestionView = null;
  questionPrompt.replaceChildren();
  if (outcome.kind === 'fight') {
    setPresenting(active, true);
    encounterFeedback.textContent = outcome.combat.correct ? 'You attack.' : 'The enemy attacks.';
    await animateFight(active, outcome, previousHp);
    if (outcome.combat.enemyDefeated || outcome.combat.playerDefeated) finishHint(active);
  } else {
    const key = outcomeCue(outcome);
    if (key) cues.emit(key);
  }

  const result = describeOutcome(outcome, active.player, previousHp);
  const continuingFight = active.pending?.kind === 'fight';
  message.textContent = continuingFight ? '' : result;
  refresh(active);
  if (outcome.kind === 'fight' && outcome.combat.enemyDefeated) view.defeatSprite(outcome.target);
  const healing = active.player.hp - previousHp;
  if (healing > 0) view.popupAt(active.floor.player, healthPopup(healing));
  if (active.status !== 'playing' && (outcome.kind === 'fight' || healing > 0)) {
    if (!presentingOutcome) setPresenting(active, true);
    await new Promise((done) => setTimeout(done, TERMINAL_IMPACT_HOLD_MS));
  }
  if (presentingOutcome) setPresenting(active, false);
  if (active.status !== 'playing') {
    showSummary(active);
  } else if (!continuingFight) {
    closeQuestion();
    if (active.floorNumber !== previousFloor) announceFloor(active);
  } else {
    encounterFeedback.textContent = result;
    if (active.player.inventory.length > 0) {
      nextFightQuestion.hidden = false;
      nextFightQuestion.focus();
    } else {
      ask(active);
    }
  }
}

/** Shows each recorded strike at contact and updates the visible health at that moment. */
async function animateFight(active: Run, outcome: Extract<AnswerOutcome, { kind: 'fight' }>, previousHp: number): Promise<void> {
  const { combat, target } = outcome;
  const { player } = active.floor;
  const from = combat.correct ? player : target.position;
  const to = combat.correct ? target.position : player;
  const impacts = combatImpacts(combat, previousHp);
  let remaining = target.enemy.hitsRemaining + combat.strikeDamage.reduce((total, damage) => total + damage, 0);
  for (const impact of impacts) {
    await view.attack(from, to, () => {
      cues.emit(impact.sound);
      view.popupAt(to, impact.popup);
      if (combat.correct) {
        remaining -= impact.damage;
        showEnemyHealth(remaining, target.enemy.hits);
        view.updateEnemyHealth(target.position, remaining, target.enemy.hits);
      } else {
        refreshHealth(active.player);
      }
    });
  }
}

/** Prevents input from replacing the map or question while damage is being shown. */
function setPresenting(active: Run, presenting: boolean): void {
  presentingOutcome = presenting;
  pauseButton.disabled = endButton.disabled = nextFightQuestion.disabled = presenting;
  refreshPowerups(active);
  refreshDebugControls(active);
}

/** Enters the adjacent floor and reopens any interaction waiting there. */
function debugMoveFloor(direction: FloorOffset): void {
  if (presentingOutcome || !run?.debugMoveFloor(direction)) return;
  closeQuestion();
  message.textContent = `Entered floor ${run.floorNumber}.`;
  refresh(run);
  announceFloor(run);
  if (run.pending) ask(run);
}

/** Applies one simulated answer to the current question. */
function simulateAnswer(correct: boolean): void {
  if (!run) return;
  resolveAnswer(run, correct, true);
}

/** Updates the player's health readout at the same time as the impact popup. */
function refreshHealth(player: Player): void {
  getElement('hud-hp').textContent = `${formatHp(player.hp)} / ${formatHp(player.maxHp)}`;
  const health = getElement<HTMLProgressElement>('hud-health');
  health.max = player.maxHp;
  health.value = player.hp;
}

/** Redraws the HUD and the map. */
function refresh(active: Run): void {
  const { player } = active;
  refreshHealth(player);
  getElement('hud-level').textContent = `Level ${player.level}`;
  getElement('hud-xp').textContent = `${player.xp % XP_PER_LEVEL} / ${XP_PER_LEVEL} XP`;
  const experience = getElement<HTMLProgressElement>('hud-experience');
  experience.max = XP_PER_LEVEL;
  experience.value = player.xp % XP_PER_LEVEL;
  const total = active.totalFloors === null ? '' : ` of ${active.totalFloors}`;
  const floorLabel = getElement('hud-floor');
  floorLabel.textContent = `${active.floor.isBossFloor ? 'Boss floor' : 'Floor'} ${active.floorNumber}${total}`;
  floorLabel.parentElement!.classList.toggle('is-boss', active.floor.isBossFloor);
  getElement('hud-streak').textContent = `Streak ${player.streak}${player.shieldActive ? ', shielded' : ''}`;
  getElement('hud-streak-chip').classList.toggle('shield-ready', player.shieldActive);
  const required = countMainEnemiesLeft(active.floor);
  const objective = floorObjective(active);
  if (floorGoal.textContent !== objective) floorGoal.textContent = objective;
  floorGoal.classList.toggle('exit-ready', required === 0);
  pauseButton.hidden = active.debug || !hasCheckpoint;
  refreshDebugControls(active);
  refreshPowerups(active);
  view.render(active.floor);
}

/** Shows floor limits and keeps simulated-answer controls steady during an interaction. */
function refreshDebugControls(active: Run): void {
  debugFloorControls.hidden = !active.debug;
  // Keep these controls visible through combat feedback, but disable them until
  // the next simulated question is ready, so the panel does not jump.
  debugAnswerControls.hidden = !active.debug || !active.pending;
  simulateCorrect.disabled = simulateWrong.disabled = presentingOutcome || active.session.current === null;
  if (!active.debug) return;
  const upBlock = active.debugFloorBlock(-1);
  const downBlock = active.debugFloorBlock(1);
  floorUp.disabled = presentingOutcome || upBlock !== null;
  floorDown.disabled = presentingOutcome || downBlock !== null;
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
  doubleDownButton.setAttribute('aria-label', `${doubleDown.name}: ${doubleDownCount}${player.doubleDownArmed ? ', armed' : ''}. Toggle with ${DOUBLE_DOWN_KEY.toUpperCase()}.`);
  doubleDownButton.setAttribute('aria-pressed', String(player.doubleDownArmed));
  doubleDownButton.title = `Toggle double-down (${DOUBLE_DOWN_KEY.toUpperCase()})`;
  doubleDownButton.querySelector('.powerup-count')!.textContent = String(doubleDownCount);
  potionButton.setAttribute('aria-label', `${potion.name}: ${potionCount}.`);
  potionButton.title = `${potion.name} (${potionCount})`;
  potionButton.querySelector('.powerup-count')!.textContent = String(potionCount);
  doubleDownButton.disabled = potionButton.disabled = presentingOutcome || session.current !== null;
}

/** Toggles double-down with the map control or keyboard shortcut. */
function toggleDoubleDown(): void {
  if (!run || presentingOutcome || run.toggleDoubleDown() === null) return;
  refreshPowerups(run);
}

/** Spends a potion, if available, and reports HP restored. */
function usePotion(): void {
  if (!run || presentingOutcome) return;
  const healed = run.useHealingPotion();
  if (healed === null) return;
  const status = run.pending?.kind === 'fight' ? encounterFeedback : message;
  status.textContent = `Healing potion restored ${formatHp(healed)} HP.`;
  refresh(run);
  view.popupAt(run.floor.player, healthPopup(healed));
  cues.showHealing(view.spriteAt(run.floor.player));
}

/** Closes the question overlay and reports the run's result and statistics. */
function showSummary(finished: Run): void {
  closeQuestion();
  const summary = finished.summary;
  getElement('summary-title').textContent = summary.won ? 'Victory!' : summary.status === 'lost' ? 'Game over' : 'Run ended';
  summaryScreen.dataset.result = summary.won ? 'won' : summary.status === 'lost' ? 'lost' : 'ended';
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
  // Debug mode is intentionally only available before a run begins.
  if (!titleScreen.hidden && !event.ctrlKey && !event.metaKey && !event.altKey
    && event.key.toLowerCase() === 'd') {
    if (!event.repeat) toggleDebugMode();
    return;
  }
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
  if (!run || presentingOutcome || run.debug || !hasCheckpoint || run.status !== 'playing') return;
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
  if (run?.pending && !presentingOutcome && !run.session.current) ask(run);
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
  if (run?.status !== 'playing' || presentingOutcome) return;
  run.end();
  message.textContent = '';
  showSummary(run);
});
backButton.addEventListener('click', showTitle);
for (const button of soundButtons) {
  button.addEventListener('click', () => {
    cues.toggleSound();
    updateSoundButtons();
  });
}

document.getElementById('app')?.style.setProperty('--min-tap', `${MIN_TAP_TARGET_PX}px`);
paint(getElement('title-crest'), 'crest');
for (const doorway of document.querySelectorAll<HTMLElement>('.doorway')) paint(doorway, 'wallFace');
for (const gate of document.querySelectorAll<HTMLElement>('.gate-closed')) paint(gate, 'gateClosed');
for (const gate of document.querySelectorAll<HTMLElement>('.gate-open')) paint(gate, 'gateOpen');
updateSoundButtons();
getElement('sprint-detail').textContent = `${SPRINT_FLOORS} floors. Defeat the boss on the last one.`;
getElement('endless-detail').textContent = `No last floor. A boss waits every ${BOSS_FLOOR_INTERVAL} floors.`;
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  refreshQuestionSets();
  refreshResumeButtons();
});
/** Loads the bundled examples before the title permits a new run. */
async function initializeQuestionLibrary(): Promise<void> {
  sprintButton.disabled = endlessButton.disabled = statsButton.disabled = true;
  try {
    await storage.initializeQuestionLibrary(loadBundledQuestionSets);
  } catch {
    reportSaveFailure('Bundled question examples could not be loaded. Reload to try again.');
  }
  refreshQuestionSets();
  showTitle();
}

void initializeQuestionLibrary();
