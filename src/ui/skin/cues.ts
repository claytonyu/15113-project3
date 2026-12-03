/** Short sounds and motion for confirmed outcomes. */
import type { CombatResult } from '../../gameplay/combat.ts';
import type { AnswerOutcome } from '../../gameplay/run.ts';
import { sound, type SoundKey } from './assets.ts';

const SOUND_VOLUME = 0.26;
const CUE_DURATION_MS = 170;
const motion: Partial<Record<SoundKey, Keyframe[]>> = {
  hit: [{ transform: 'translateX(0)' }, { transform: 'translateX(8%)' }, { transform: 'translateX(0)' }],
  guard: [{ filter: 'brightness(1)' }, { filter: 'brightness(1.25)' }, { filter: 'brightness(1)' }],
  hurt: [{ transform: 'translateX(0)' }, { transform: 'translateX(-8%)', filter: 'brightness(0.78)' }, { transform: 'translateX(0)' }],
  recover: [{ filter: 'brightness(1)' }, { filter: 'brightness(1.25)' }, { filter: 'brightness(1)' }],
};

/** Selects by what happened in combat, including a correct answer that missed. */
export function combatCue(combat: CombatResult): SoundKey | undefined {
  if (combat.shieldUsed || combat.dodged) return 'guard';
  if (combat.damageDealt > 0) return 'hit';
  if (combat.hpLost > 0) return 'hurt';
}

/** Chooses a quiet cue for the actual result, after the reveal is confirmed. */
export function outcomeCue(outcome: AnswerOutcome): SoundKey | undefined {
  if (outcome.kind === 'fight') return combatCue(outcome.combat);
  if (!outcome.correct) return;
  return outcome.kind === 'exit' ? 'descend' : 'unlock';
}

/** Keeps one clip and one visual cue active at a time. */
export class GameCues {
  enabled: boolean;
  private readonly setting: string;
  private clip = new Audio();
  private animation?: Animation;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /** Gives the game and the separate design preview independent preferences. */
  constructor(setting = 'dungeon-flashcards.sound') {
    this.setting = setting;
    this.enabled = readSoundSetting(setting);
  }

  /** Stores the preference when the browser provides local storage. */
  toggleSound(): void {
    this.enabled = !this.enabled;
    if (!this.enabled) this.clip.pause();
    try {
      localStorage.setItem(this.setting, String(this.enabled));
    } catch {
      // The in-memory preference still applies when storage is blocked.
    }
  }

  /** An explicit audition can play even when encounter sound is muted. */
  play(key: SoundKey): void {
    this.clip.pause();
    this.clip.src = sound[key];
    this.clip.volume = SOUND_VOLUME;
    void this.clip.play().catch(() => { /* Visual feedback still works if audio is unavailable. */ });
  }

  /** Animates the target briefly while the text and quiz remain usable. */
  show(key: SoundKey, target?: HTMLElement): void {
    if (this.enabled) this.play(key);
    this.animation?.cancel();
    if (!target || this.reducedMotion.matches) return;
    const frames = motion[key];
    if (frames) {
      this.animation = target.animate(frames, { duration: CUE_DURATION_MS, easing: 'ease-out' });
    }
  }
}

/** Starts with sound enabled on the first visit. Playback requires an action. */
function readSoundSetting(setting: string): boolean {
  try {
    return localStorage.getItem(setting) !== 'false';
  } catch {
    return true;
  }
}
