/** Short sounds and motion for confirmed outcomes. */
import type { AnswerOutcome, Interaction } from '../../gameplay/run.ts';
import { music, sound, type SoundKey } from './assets.ts';

const SOUND_VOLUME = 0.26;
const MUSIC_VOLUME = 0.10;
const CUE_DURATION_MS = 170;
const healMotion = [{ filter: 'brightness(1)' }, { filter: 'brightness(1.25)' }, { filter: 'brightness(1)' }];

/** Chooses a quiet cue for the actual result, after the reveal is confirmed. */
export function outcomeCue(outcome: Exclude<AnswerOutcome, { kind: 'fight' }>): SoundKey | undefined {
  if (!outcome.correct) return;
  return outcome.kind === 'exit' ? 'descend' : 'unlock';
}

/** Selects a sound for identifying a new challenge before the first question. */
export function challengeCue(kind: Interaction['kind']): SoundKey | undefined {
  switch (kind) {
    case 'fight': return 'faceEnemy';
    case 'door': return 'faceDoor';
    case 'chest': return 'faceChest';
  }
}

/** Plays steps in their own channel so movement cannot cut off encounter sounds. */
export class GameCues {
  enabled: boolean;
  private readonly setting: string;
  private clip = new Audio();
  private readonly footsteps = new Set<HTMLAudioElement>();
  private dungeonMusic = new Audio(music.dungeon);
  private dungeonActive = false;
  private nextStep: SoundKey = 'stepA';
  private animation?: Animation;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /** Gives the game and the separate design preview independent preferences. */
  constructor(setting = 'dungeon-flashcards.sound') {
    this.setting = setting;
    this.enabled = readSoundSetting(setting);
    this.dungeonMusic.loop = true;
    this.dungeonMusic.preload = 'auto';
    this.dungeonMusic.volume = MUSIC_VOLUME;
  }

  /** Starts the looping music when the player enters a dungeon run. */
  startDungeonMusic(): void {
    this.dungeonActive = true;
    if (this.enabled) this.playDungeonMusic();
  }

  /** Stops and rewinds the music when the player leaves a dungeon run. */
  stopDungeonMusic(): void {
    this.dungeonActive = false;
    this.dungeonMusic.pause();
    this.dungeonMusic.currentTime = 0;
  }

  /** Starts music without surfacing a rejected browser playback promise. */
  private playDungeonMusic(): void {
    void this.dungeonMusic.play().catch(() => { /* The browser may require another player action. */ });
  }

  /** Stores the preference when the browser provides local storage. */
  toggleSound(): void {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.clip.pause();
      for (const footstep of this.footsteps) footstep.pause();
      this.footsteps.clear();
      this.dungeonMusic.pause();
    } else if (this.dungeonActive) {
      this.playDungeonMusic();
    }
    try {
      localStorage.setItem(this.setting, String(this.enabled));
    } catch {
      // The in-memory preference still applies when storage is blocked.
    }
  }

  /** An explicit audition can play even when encounter sound is muted. */
  play(key: SoundKey): void {
    if (key === 'stepA' || key === 'stepB') {
      this.playFootstep(key);
      return;
    }
    this.clip.pause();
    this.clip.src = sound[key];
    this.clip.volume = SOUND_VOLUME;
    void this.clip.play().catch(() => { /* Visual feedback still works if audio is unavailable. */ });
  }
  /** Uses one audio element per step so quick movement does not cut off an earlier footstep. */
  private playFootstep(key: Extract<SoundKey, 'stepA' | 'stepB'>): void {
    const footstep = new Audio(sound[key]);
    footstep.volume = SOUND_VOLUME;
    this.footsteps.add(footstep);
    footstep.addEventListener('ended', () => this.footsteps.delete(footstep), { once: true });
    void footstep.play().catch(() => this.footsteps.delete(footstep));
  }

  /** Routes in-game sounds through the saved mute preference. */
  emit(key: SoundKey): void {
    if (this.enabled) this.play(key);
  }

  /** Alternates soft footsteps when movement succeeds. */
  step(): void {
    this.emit(this.nextStep);
    this.nextStep = this.nextStep === 'stepA' ? 'stepB' : 'stepA';
  }

  /** Highlights the healed actor without changing its position. */
  showHealing(target?: HTMLElement): void {
    this.emit('recover');
    this.animation?.cancel();
    if (!target || this.reducedMotion.matches) return;
    this.animation = target.animate(healMotion, { duration: CUE_DURATION_MS, easing: 'ease-out' });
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
