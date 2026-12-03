/** Versioned browser persistence. The supplied storage may be unavailable. */
import { ANSWER_LOG_MAX } from '../config.ts';
import { ENEMY_LEGEND } from '../data/floors.ts';
import { BUNDLED_QUESTION_SET_IDS, SAMPLE_SET } from '../data/sampleSet.ts';
import type { RunMode } from '../gameplay/run.ts';
import type { RunCheckpoint } from '../gameplay/runCheckpoint.ts';
import { ANSWER_FORMAT_ORDER, type AnswerFormat, type FormatProgress } from '../learning/formatProgress.ts';
import { createSetStats, type AnswerLogEntry, type QuestionProgress, type SetStats } from '../learning/stats.ts';
import { parseFloor } from '../model/floor.ts';
import type { Question, QuestionSet } from '../model/question.ts';

const STATS_KEY = 'dungeon-flashcards:stats:v2';
const LEGACY_STATS_KEY = 'dungeon-flashcards:stats:v1';
const LEGACY_TYPED_STREAK = 2;
const RUN_KEY = 'dungeon-flashcards:run:v1:';
const LEGACY_CUSTOM_SETS_KEY = 'dungeon-flashcards:custom-sets:v1';
const LIBRARY_KEY = 'dungeon-flashcards:question-library:v1';

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface QuestionLibrary {
  sets: QuestionSet[];
  selectedIds: string[];
}

export type BundledQuestionSetLoader = () => Promise<QuestionSet[]>;

export class GameStorage {
  private readonly storage: KeyValueStorage | null;
  private inMemoryLibrary: QuestionLibrary | null = null;

  /** Accepts localStorage or a test substitute. */
  constructor(storage: KeyValueStorage | null) {
    this.storage = storage;
  }

  /** Loads browser-created or user-imported decks, excluding bundled examples. */
  loadCustomSets(): QuestionSet[] {
    return this.loadQuestionLibrary().sets.filter(({ id }) => !BUNDLED_QUESTION_SET_IDS.has(id));
  }

  /** Adds a fresh deck without replacing an existing deck or its progress. */
  saveCustomSet(set: QuestionSet): boolean {
    const library = this.loadQuestionLibrary();
    if (library.sets.some(({ id }) => id === set.id) || set.questions.length === 0) return false;
    library.sets.push(set);
    return this.saveQuestionLibrary(library);
  }

  /** Loads saved sets, preserving an initialized in-memory library when storage is unavailable. */
  loadQuestionLibrary(): QuestionLibrary {
    if (this.inMemoryLibrary) return this.inMemoryLibrary;
    const data = this.read(LIBRARY_KEY);
    if (isQuestionLibrary(data)) return data;
    const legacy = this.read(LEGACY_CUSTOM_SETS_KEY);
    const library = bundledQuestionLibrary();
    if (Array.isArray(legacy)) {
      for (const set of legacy.filter(isQuestionSet)) {
        if (!library.sets.some(({ id }) => id === set.id)) library.sets.push(set);
      }
    }
    return library;
  }

  /** Loads all bundled TSV decks once when the browser has no valid saved library. */
  async initializeQuestionLibrary(loadBundledSets: BundledQuestionSetLoader): Promise<QuestionLibrary> {
    if (this.inMemoryLibrary) return this.inMemoryLibrary;
    const saved = this.read(LIBRARY_KEY);
    if (isQuestionLibrary(saved)) return saved;
    const sets = await loadBundledSets();
    const legacy = this.read(LEGACY_CUSTOM_SETS_KEY);
    if (Array.isArray(legacy)) {
      for (const set of legacy.filter(isQuestionSet)) {
        if (!sets.some(({ id }) => id === set.id)) sets.push(set);
      }
    }
    const selectedIds = sets.filter((set) => set.questions.length > 0).map(({ id }) => id);
    const library = { sets, selectedIds };
    this.inMemoryLibrary = library;
    try {
      this.storage?.setItem(LIBRARY_KEY, JSON.stringify(library));
    } catch { /* Keep the loaded library in memory for this visit. */ }
    return library;
  }

  /** Pins old checkpoints to the original cards before making library edits visible. */
  saveQuestionLibrary(library: QuestionLibrary): boolean {
    try {
      if (!this.storage || !isQuestionLibrary(library)) return false;
      const originalSets = this.loadQuestionLibrary().sets;
      for (const mode of ['sprint', 'endless'] as const) {
        const checkpoint = this.loadCheckpoint(mode);
        if (!checkpoint || checkpoint.questionSets) continue;
        const set = originalSets.find(({ id }) => id === (checkpoint.setId ?? SAMPLE_SET.id));
        if (set?.questions.length && !this.saveCheckpoint(mode, { ...checkpoint, questionSets: [set] })) {
          return false;
        }
      }
      this.storage.setItem(LIBRARY_KEY, JSON.stringify(library));
      this.inMemoryLibrary = library;
      return true;
    } catch {
      return false;
    }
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
    return decodeStats(this.readSet(STATS_KEY, setId))
      ?? decodeStats(this.readSet(LEGACY_STATS_KEY, setId), true)
      ?? createSetStats();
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

  /** Reads an individual set without treating inherited keys as saved data. */
  private readSet(key: string, setId: string): unknown {
    const data = this.read(key);
    return isRecord(data) && Object.hasOwn(data, setId) ? data[setId] : undefined;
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

/** Provides a fresh, selected bundled library when storage has no saved library. */
function bundledQuestionLibrary(): QuestionLibrary {
  return { sets: [structuredClone(SAMPLE_SET)], selectedIds: [SAMPLE_SET.id] };
}

/** Opens browser storage, which may be disabled in this browser. */
export function openBrowserStorage(): GameStorage {
  try {
    return new GameStorage(window.localStorage);
  } catch {
    return new GameStorage(null);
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

/** Checks that a stored card can be asked and graded by the current game. */
function isRecallQuestion(value: unknown): value is Question {
  return isRecord(value) && (value.type === undefined || value.type === 'recall')
    && typeof value.id === 'string' && value.id !== ''
    && typeof value.prompt === 'string' && value.prompt.trim() !== ''
    && Array.isArray(value.answers) && value.answers.length > 0
    && value.answers.every((answer) => typeof answer === 'string' && answer.trim() !== '');
}

/** Checks stored deck contents, including uniqueness of IDs used by the scheduler. */
function isQuestionSet(value: unknown): value is QuestionSet {
  return isRecord(value) && typeof value.id === 'string' && value.id !== ''
    && typeof value.name === 'string' && value.name.trim() !== ''
    && Array.isArray(value.questions)
    && value.questions.every(isRecallQuestion)
    && new Set(value.questions.map(({ id }) => id)).size === value.questions.length;
}

/** Checks set IDs are unique so cards and their saved history stay associated. */
function isQuestionSetList(value: unknown): value is QuestionSet[] {
  return Array.isArray(value) && value.every(isQuestionSet)
    && new Set(value.map(({ id }) => id)).size === value.length;
}

/** Accepts an empty library or selection while rejecting dangling selection IDs. */
function isQuestionLibrary(value: unknown): value is QuestionLibrary {
  if (!isRecord(value) || !isQuestionSetList(value.sets) || !Array.isArray(value.selectedIds)) return false;
  const playableIds = new Set(value.sets.filter((set) => set.questions.length > 0).map(({ id }) => id));
  return value.selectedIds.every((id) => playableIds.has(id))
    && new Set(value.selectedIds).size === value.selectedIds.length;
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
    || (value.setId !== undefined && (typeof value.setId !== 'string' || value.setId === ''))
    || !isCount(value.floorsCleared) || value.floorsCleared !== value.floorNumber - 1
    || !isCount(value.questionsAnswered) || !isCount(value.correctCount) || value.correctCount > value.questionsAnswered
    || !Array.isArray(value.missedQuestionIds) || !value.missedQuestionIds.every((id) => typeof id === 'string')
    || typeof value.includeReviewEnemies !== 'boolean' || !isPlayer(value.player)) return false;
  if (value.questionSets !== undefined && (!isQuestionSetList(value.questionSets)
    || value.questionSets.length === 0 || value.questionSets.some((set) => set.questions.length === 0))) return false;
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
function decodeStats(value: unknown, legacy = false): SetStats | null {
  if (!isRecord(value) || !isCount(value.encounterCount) || !isRecord(value.progress)
    || !Array.isArray(value.log) || value.log.length > value.encounterCount || !value.log.every(isAnswer)) return null;
  const encounterCount = value.encounterCount;
  const progress: SetStats['progress'] = {};
  for (const [id, tuple] of Object.entries(value.progress)) {
    if (!isProgress(tuple, encounterCount)) return null;
    Object.defineProperty(progress, id, { value: tuple, writable: true, enumerable: true, configurable: true });
  }
  const scheduling = legacy ? migrateLegacyScheduling(progress) : decodeScheduling(value.scheduling, progress);
  if (!scheduling) return null;
  return { encounterCount, progress, scheduling, log: value.log.slice(-ANSWER_LOG_MAX) };
}

/** Uses the previous two-answer rule to preserve the old prompt, without guessing old formats. */
function migrateLegacyScheduling(progress: SetStats['progress']): SetStats['scheduling'] {
  return Object.fromEntries(Object.entries(progress).map(([id, [, , streak]]) => {
    const typed = streak >= LEGACY_TYPED_STREAK;
    const state: FormatProgress = { format: typed ? 'typed' : 'mc', promotionStreak: typed ? 0 : streak, counts: {} };
    return [id, state];
  }));
}

/** Checks stored format IDs against the supported formats. */
function isAnswerFormat(value: unknown): value is AnswerFormat {
  return ANSWER_FORMAT_ORDER.some((format) => format === value);
}

/** Reads optional per-format counts and checks them against the overall totals. */
function decodeScheduling(value: unknown, progress: SetStats['progress']): SetStats['scheduling'] | null {
  if (!isRecord(value)) return null;
  const scheduling: SetStats['scheduling'] = {};
  for (const [id, entry] of Object.entries(value)) {
    if (!Object.hasOwn(progress, id)) return null;
    const state = decodeFormatProgress(entry, progress[id]!);
    if (!state) return null;
    Object.defineProperty(scheduling, id, { value: state, writable: true, enumerable: true, configurable: true });
  }
  return scheduling;
}

/** Rejects impossible format histories while allowing migrated cards with empty counts. */
function decodeFormatProgress(value: unknown, [shown, wrong, streak]: QuestionProgress): FormatProgress | null {
  if (!isRecord(value) || !isAnswerFormat(value.format) || !isCount(value.promotionStreak)
    || value.promotionStreak > streak || !isRecord(value.counts)) return null;
  const counts: FormatProgress['counts'] = {};
  let attempts = 0;
  let misses = 0;
  for (const [format, tuple] of Object.entries(value.counts)) {
    if (!isAnswerFormat(format) || !Array.isArray(tuple) || tuple.length !== 2) return null;
    const [formatShown, formatWrong] = tuple;
    if (!isCount(formatShown) || !isCount(formatWrong) || formatWrong > formatShown) return null;
    counts[format] = [formatShown, formatWrong];
    attempts += formatShown;
    misses += formatWrong;
  }
  if (misses > wrong || attempts - misses > shown - wrong) return null;
  return { format: value.format, promotionStreak: value.promotionStreak, counts };
}
