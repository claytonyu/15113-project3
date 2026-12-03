/** Runs a repeatable Step 8 encounter without saving to the player's study data. */
import { STREAK_SHIELD_THRESHOLD, XP_PER_LEVEL } from '../config.ts';
import { Run } from '../gameplay/run.ts';
import { describeOutcome, formatHp } from '../ui/feedback.ts';
import { askQuestion } from '../ui/questionView.ts';
import { paint, sound, type SoundKey } from '../ui/skin/assets.ts';
import { GameCues } from '../ui/skin/cues.ts';
import { combatImpacts, lunge, mountPopup } from '../ui/skin/impacts.ts';
import { drawRoom, emberGate } from './room.ts';
import './preview.css';

const room = element('room');
const question = element('question');
const aftermath = element('aftermath');
const resultTitle = element('result-title');
const next = element<HTMLButtonElement>('next');
const feedback = element('feedback');
const soundToggle = element<HTMLButtonElement>('sound-toggle');
const cues = new GameCues('dungeon-flashcards.preview-sound');
let run: Run;
let scene: ReturnType<typeof drawRoom>;
let closeQuestion: (() => void) | undefined;

/** Gets a required element from the fixed preview page. */
function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

/** Makes the first hit and the first shield block repeatable for reviewers. */
function reset(focus: boolean): void {
  closeQuestion?.();
  run = new Run({ floors: [emberGate], rng: () => 0.45 });
  run.player.streak = STREAK_SHIELD_THRESHOLD;
  run.floor.enemies[0]!.enemy.name = 'Ember Imp';
  scene = drawRoom(room, run.floor);
  run.move('right');
  updateHud();
  updateEnemy();
  showQuestion(focus);
}

/** Updates readouts from the live preview player. */
function updateHud(): void {
  const { hp, maxHp, level, xp, streak, shieldActive } = run.player;
  const hpMeter = element<HTMLProgressElement>('hp-meter');
  hpMeter.max = maxHp;
  hpMeter.value = hp;
  element('hp-label').textContent = `${formatHp(hp)} / ${formatHp(maxHp)}`;
  const xpMeter = element<HTMLProgressElement>('xp-meter');
  xpMeter.max = XP_PER_LEVEL;
  xpMeter.value = xp % XP_PER_LEVEL;
  element('level-label').textContent = `Level ${level}`;
  element('xp-label').textContent = `${xp % XP_PER_LEVEL} XP`;
  const streakLabel = element('streak');
  streakLabel.textContent = shieldActive ? `Streak ${streak} · Shield ready` : `Streak ${streak}`;
  streakLabel.classList.toggle('shield-ready', shieldActive);
}

/** Reads the remaining enemy from the game rather than tracking a second health value. */
function updateEnemy(): void {
  const enemy = run.floor.enemies[0]?.enemy;
  element('enemy-status').textContent = enemy
    ? `${enemy.name} · ${enemy.hitsRemaining} ${enemy.hitsRemaining === 1 ? 'hit' : 'hits'} left`
    : 'Ember Gate unlocked';
}

/** Uses the real reveal and confirmation flow from the game. */
function showQuestion(focus: boolean): void {
  aftermath.hidden = true;
  feedback.textContent = '';
  feedback.removeAttribute('data-cue');
  closeQuestion = askQuestion(question, run.session, ({ correct }) => { void showOutcome(correct); });
  if (focus) question.querySelector<HTMLElement>('button')?.focus();
}

/** Shows the combat result and leaves time to review it before the next question. */
async function showOutcome(correct: boolean): Promise<void> {
  const active = run;
  const previousHp = active.player.hp;
  const outcome = active.answer(correct);
  if (outcome.kind !== 'fight') return;
  const { hero, imp } = scene;
  const [attacker, target] = correct ? [hero, imp] : [imp, hero];
  const direction = correct ? 1 : -1;
  for (const impact of combatImpacts(outcome.combat, previousHp)) {
    await lunge(attacker, direction * attacker.clientWidth, 0, () => {
      if (run !== active) return;
      cues.emit(impact.sound);
      mountPopup(target, impact.popup);
      feedback.dataset.cue = impact.sound;
      updateHud();
      updateEnemy();
    });
    if (run !== active) return;
  }

  if (outcome.combat.enemyDefeated) {
    scene.imp.classList.add('defeated');
    paint(scene.gate, 'gateOpen');
  }
  updateHud();
  updateEnemy();
  feedback.textContent = describeOutcome(outcome, active.player, previousHp);
  resultTitle.textContent = outcome.combat.enemyDefeated ? 'Gate unlocked' : correct ? 'Correct answer' : 'Incorrect answer';
  if (outcome.combat.playerDefeated) resultTitle.textContent = 'Encounter lost';
  next.hidden = run.pending === null;
  aftermath.hidden = false;
  (next.hidden ? resultTitle : next).focus();
}

/** Applies the persisted sound preference to the visible toggle. */
function updateSoundToggle(): void {
  soundToggle.setAttribute('aria-pressed', String(cues.enabled));
  soundToggle.querySelector('span')!.textContent = cues.enabled ? 'On' : 'Off';
}

paint(document.querySelector<HTMLElement>('.crest')!, 'crest');
paint(document.querySelector<HTMLElement>('.enemy-portrait')!, 'imp');
soundToggle.addEventListener('click', () => {
  cues.toggleSound();
  updateSoundToggle();
});
element('reset').addEventListener('click', () => reset(true));
next.addEventListener('click', () => showQuestion(true));
document.querySelectorAll<HTMLButtonElement>('[data-sound]').forEach((button) => {
  const key = button.dataset.sound as SoundKey;
  if (key in sound) button.addEventListener('click', () => cues.play(key));
});
updateSoundToggle();
reset(false);
