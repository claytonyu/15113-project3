/** Versioned browser persistence. The supplied storage may be unavailable. */
import { ANSWER_LOG_MAX } from '../config.ts';
import { ENEMY_LEGEND } from '../data/floors.ts';
import type { RunMode } from '../gameplay/run.ts';
import type { RunCheckpoint } from '../gameplay/runCheckpoint.ts';
import { createSetStats, type AnswerLogEntry, type QuestionProgress, type SetStats } from '../learning/stats.ts';
import { parseFloor } from '../model/floor.ts';

const STATS_KEY = 'dungeon-flashcards:stats:v1';
const RUN_KEY = 'dungeon-flashcards:run:v1:';

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class GameStorage {
  private readonly storage: KeyValueStorage | null;

  /** Accepts localStorage or a test substitute. */
  constructor(storage: KeyValueStorage | null) {
    this.storage = storage;
  }

  /** Loads just the selected mode's checkpoint and ignores unreadable data. */
  loadCheckpoint(mode: RunMode): RunCheckpoint | null {
    const data = this.read(RUN_KEY + mode);
    return isCheckpoint(data, mode) ? data : null;
  }

  /** Replaces or deletes the selected mode's checkpoint. */
  saveCheckpoint(mode: RunMode, checkpoint: RunCheckpoint | null): boolean {
    try {
      if (!this.storage) return false;
      if (checkpoint) this.storage.setItem(RUN_KEY + mode, JSON.stringify(checkpoint));
      else this.storage.removeItem(RUN_KEY + mode);
      return true;
    } catch {
      return false;
    }
  }

  /** Returns a fresh statistics object when this set has no usable saved data. */
  loadStats(setId: string): SetStats {
    const data = this.read(STATS_KEY);
    const stats = isRecord(data) && Object.hasOwn(data, setId) ? data[setId] : undefined;
    return decodeStats(stats) ?? createSetStats();
  }

  /** Updates one set while preserving other sets in the same versioned entry. */
  saveStats(setId: string, stats: SetStats): boolean {
    try {
      if (!this.storage) return false;
      const existing = this.read(STATS_KEY);
      const data = { ...(isRecord(existing) ? existing : {}), [setId]: stats };
      this.storage.setItem(STATS_KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  /** Treats blocked storage or invalid JSON as absent. */
  private read(key: string): unknown {
    try {
      const value = this.storage?.getItem(key);
      return value == null ? undefined : JSON.parse(value);
    } catch {
      return undefined;
    }
  }
}

/** Narrows a JSON object for field checks. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Checks an encounter counter or other whole number that starts at zero. */
function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** Checks a nonnegative finite value such as HP or response time. */
function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** Checks a probability value in saved equipment. */
function isChance(value: unknown): value is number {
  return isAmount(value) && value <= 1;
}

/** Validates saved metadata common to equipment and inventory items. */
function isNamedItem(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string';
}

/** Keeps malformed equipment and player values out of a resumed run. */
function isPlayer(value: unknown): boolean {
  if (!isRecord(value) || !isAmount(value.hp) || !isAmount(value.maxHp) || value.hp <= 0
    || value.hp > value.maxHp || !isCount(value.xp) || !isCount(value.streak)
    || typeof value.doubleDownArmed !== 'boolean' || !Array.isArray(value.inventory)
    || !value.inventory.every(isNamedItem) || !isRecord(value.equipment)) return false;
  const { weapon, armor } = value.equipment;
  return isNamedItem(weapon) && isAmount(weapon.damage) && weapon.damage > 0
    && isChance(weapon.missChance) && isChance(weapon.doubleChance)
    && isNamedItem(armor) && isChance(armor.dodgeChance);
}

/** Validates the checkpoint independently of current generator sizes or RNG. */
function isCheckpoint(value: unknown, mode: RunMode): value is RunCheckpoint {
  if (!isRecord(value) || value.mode !== mode || !isCount(value.floorNumber) || value.floorNumber < 1
    || !isCount(value.floorsCleared) || value.floorsCleared !== value.floorNumber - 1
    || !isCount(value.questionsAnswered) || !isCount(value.correctCount) || value.correctCount > value.questionsAnswered
    || !Array.isArray(value.missedQuestionIds) || !value.missedQuestionIds.every((id) => typeof id === 'string')
    || typeof value.includeReviewEnemies !== 'boolean' || !isPlayer(value.player)) return false;
  if (mode === 'endless' ? value.totalFloors !== null
    : !isCount(value.totalFloors) || value.totalFloors < value.floorNumber) return false;
  const definition = value.definition;
  if (!isRecord(definition) || typeof definition.id !== 'string' || !Array.isArray(definition.map)
    || !definition.map.every((row) => typeof row === 'string')) return false;
  try {
    parseFloor({ id: definition.id, map: definition.map }, ENEMY_LEGEND, {
      includeReviewEnemies: value.includeReviewEnemies,
    });
    return true;
  } catch {
    return false;
  }
}

/** Checks the compact per-question progress tuple. */
function isProgress(tuple: unknown, encounterCount: number): tuple is QuestionProgress {
  if (!Array.isArray(tuple) || tuple.length !== 4) return false;
  const [shown, wrong, streak, lastSeen] = tuple;
  return isCount(shown) && isCount(wrong) && isCount(streak) && isCount(lastSeen)
    && shown <= encounterCount && wrong <= shown && streak <= shown - wrong && lastSeen <= encounterCount;
}

/** Checks the compact answer-log tuple. */
function isAnswer(tuple: unknown): tuple is AnswerLogEntry {
  return Array.isArray(tuple) && tuple.length === 3 && typeof tuple[0] === 'string'
    && typeof tuple[1] === 'boolean' && isAmount(tuple[2]);
}

/** Reads the saved counters, bounding the log even if its configured cap changed. */
function decodeStats(value: unknown): SetStats | null {
  if (!isRecord(value) || !isCount(value.encounterCount) || !isRecord(value.progress)
    || !Array.isArray(value.log) || value.log.length > value.encounterCount || !value.log.every(isAnswer)) return null;
  const encounterCount = value.encounterCount;
  const progress: SetStats['progress'] = {};
  for (const [id, tuple] of Object.entries(value.progress)) {
    if (!isProgress(tuple, encounterCount)) return null;
    Object.defineProperty(progress, id, { value: tuple, writable: true, enumerable: true, configurable: true });
  }
  return { encounterCount, progress, log: value.log.slice(-ANSWER_LOG_MAX) };
}
