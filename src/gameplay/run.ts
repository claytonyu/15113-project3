/**
 * One run through the dungeon (GAMEPLAY.md > Core Game Loop): the floor
 * sequence, the player, and the quiz session, plus the rules that turn a bump
 * on the map into a question and its consequences. DOM-free. The UI drives it
 * like this:
 *
 *   run.move('right');                  // a bump may set run.pending
 *   while (run.pending) {               // ask run.session, then:
 *     const outcome = run.answer(final.correct);
 *   }
 *
 * A fight stays pending until the enemy or the player is defeated. A door or
 * exit asks one question per bump, so a wrong answer lets the player walk away.
 */
import {
  BOSS_FLOOR_INTERVAL, BOSS_POWERUP_REWARD_COUNT, FLOOR_CLEAR_HEAL,
  HEALING_POTION_HEAL, OPTIONAL_ENEMY_HEAL, POWERUP_DEFINITIONS, REVIEW_ENEMY_HEAL, SPRINT_FLOORS,
} from '../config.ts';
import { ENEMY_LEGEND } from '../data/floors.ts';
import { SAMPLE_SET } from '../data/sampleSet.ts';
import { parseFloor, type Chest, type Direction, type Door, type Floor, type FloorDefinition, type FloorEnemy } from '../model/floor.ts';
import { Armor, Powerup, Weapon } from '../model/gameObjects.ts';
import type { Question, QuestionSet } from '../model/question.ts';
import { resolveAnswer, type CombatResult } from './combat.ts';
import { generateFloor } from './floorGeneration.ts';
import { collectChest, defeatEnemy, movePlayer, unlockDoor, type MoveResult } from './movement.ts';
import { Player } from './player.ts';
import { QuizSession } from '../learning/quizSession.ts';
import { ReviewRun } from '../learning/reviewRun.ts';
import type { SetStats } from '../learning/stats.ts';
import type { Rng } from '../shared/random.ts';
import type { RunCheckpoint } from './runCheckpoint.ts';

export type RunMode = 'sprint' | 'endless';
export type RunStatus = 'playing' | 'won' | 'lost' | 'ended';
export type FloorOffset = -1 | 1;

/** The bump waiting for an answer. */
export type Interaction =
  | { kind: 'fight'; target: FloorEnemy }
  | { kind: 'door'; door: Door }
  | { kind: 'chest'; chest: Chest }
  | { kind: 'exit' };

/** What one answer did, so the UI can show feedback. */
export type AnswerOutcome =
  | { kind: 'fight'; target: FloorEnemy; combat: CombatResult; healed: number; rewards: Powerup[] }
  | { kind: 'door'; correct: boolean; levelsGained: number }
  | { kind: 'chest'; correct: boolean; levelsGained: number; reward: Powerup | null }
  /** `healed` is the floor-clear heal actually restored (0 on a wrong answer). */
  | { kind: 'exit'; correct: boolean; levelsGained: number; healed: number };

export interface RunSummary {
  mode: RunMode;
  status: RunStatus;
  won: boolean;
  floorsCleared: number;
  totalFloors: number | null;
  questionsAnswered: number;
  correctCount: number;
  /** Correct answers as a fraction from 0 to 1; 0 if nothing was answered. */
  accuracy: number;
  level: number;
}

/** Injectable for tests. The real game passes nothing and stays unseeded. */
export interface RunOptions {
  mode?: RunMode;
  debug?: boolean;
  rng?: Rng;
  /** Milliseconds clock for the quiz session's response times. */
  now?: () => number;
  /** Optional explicit layout sequence for a finite sprint. */
  floors?: readonly FloorDefinition[];
  checkpoint?: RunCheckpoint;
  questionSet?: QuestionSet;
  questionSets?: QuestionSet[];
  stats?: SetStats;
  statsBySet?: ReadonlyMap<string, SetStats>;
  onProgress?: (stats: SetStats, setId: string) => void;
  /** Publishes a floor-entry snapshot, or null when the run ends. */
  onCheckpoint?: (mode: RunMode, checkpoint: RunCheckpoint | null) => void;
}

/** The live floor plus the interaction to resume if the player returns. */
interface DebugFloorVisit {
  floor: Floor;
  pending: Interaction | null;
  cleared: boolean;
}

/** Tracks the active floor and carries player and quiz state across transitions. */
export class Run {
  readonly mode: RunMode;
  readonly debug: boolean;
  /** Endless mode has no last floor. */
  readonly totalFloors: number | null;
  /** One player for the whole run, so HP, XP and the streak carry over between floors. */
  readonly player = new Player();
  readonly session: QuizSession;
  floor: Floor;
  /** The interaction waiting for an answer, or null while the player can move. */
  pending: Interaction | null = null;
  status: RunStatus = 'playing';
  floorsCleared = 0;
  questionsAnswered = 0;
  correctCount = 0;
  private currentFloorNumber = 1;
  private readonly rng: Rng;
  private readonly now?: () => number;
  private readonly onProgress?: RunOptions['onProgress'];
  private readonly onCheckpoint?: RunOptions['onCheckpoint'];
  private readonly floorOverrides?: readonly FloorDefinition[];
  private readonly debugFloors: Map<number, DebugFloorVisit> | null;
  private review: ReviewRun | null = null;

  constructor(options: RunOptions = {}) {
    this.debug = options.debug ?? false;
    const checkpoint = this.debug ? undefined : options.checkpoint;
    this.mode = checkpoint?.mode ?? options.mode ?? 'sprint';
    this.debugFloors = this.debug ? new Map() : null;
    if (options.floors && (this.mode === 'endless' || options.floors.length === 0)) {
      throw new Error('An explicit floor sequence must be a non-empty sprint.');
    }
    this.floorOverrides = options.floors?.slice();
    this.totalFloors = this.mode === 'endless' ? null : (checkpoint?.totalFloors ?? this.floorOverrides?.length ?? SPRINT_FLOORS);
    this.rng = options.rng ?? Math.random;
    this.now = options.now;
    this.onProgress = this.debug ? undefined : options.onProgress;
    this.onCheckpoint = this.debug ? undefined : options.onCheckpoint;
    const questionSets = checkpoint?.questionSets ?? options.questionSets ?? [options.questionSet ?? SAMPLE_SET];
    if (checkpoint && !checkpoint.questionSets
      && (questionSets.length !== 1 || (checkpoint.setId ?? SAMPLE_SET.id) !== questionSets[0]?.id)) {
      throw new Error('A run must resume with its original question set.');
    }
    this.session = new QuizSession(structuredClone(questionSets), {
      rng: this.rng,
      now: this.now,
      stats: this.debug ? undefined : options.stats,
      statsBySet: this.debug ? undefined : options.statsBySet,
      onProgress: this.onProgress,
    });
    this.currentFloorNumber = checkpoint?.floorNumber ?? 1;
    if (checkpoint) {
      this.restoreEntryState(checkpoint);
      this.floor = parseFloor(checkpoint.definition, ENEMY_LEGEND, {
        includeReviewEnemies: checkpoint.includeReviewEnemies,
      });
    } else {
      this.floor = this.loadFloor(this.floorNumber);
    }
  }

  /** Starts at 1 and feeds depth damage. Stays on the last floor once the run is won. */
  get floorNumber(): number {
    return this.currentFloorNumber;
  }

  /** Gives the HUD a reason whenever a debug arrow is unavailable. */
  debugFloorBlock(direction: FloorOffset): string | null {
    if (!this.debug) return 'Debug mode is disabled.';
    if (this.status !== 'playing') return 'The run has ended.';
    if (direction === -1 && this.floorNumber === 1) return 'Already on the first floor.';
    if (direction === 1 && this.floorNumber === this.totalFloors) return 'The boss floor is the last floor of the sprint.';
    return null;
  }

  /** Switches floors without awarding a clear or changing either floor's contents. */
  debugMoveFloor(direction: FloorOffset): boolean {
    if (this.debugFloorBlock(direction) !== null) return false;
    this.session.cancel();
    this.enterFloor(this.floorNumber + direction);
    return true;
  }

  /** Applies a simulated grade without recording a learning encounter. */
  debugAnswer(correct: boolean): AnswerOutcome | null {
    if (!this.debug || this.status !== 'playing' || !this.pending) return null;
    this.session.cancel();
    return this.answer(correct);
  }

  /** The ranked practice cards for a review enemy, if one is being fought. */
  get reviewEnemyQuestions(): Question[] | undefined {
    if (this.pending?.kind !== 'fight' || this.pending.target.role !== 'review') return undefined;
    return this.session.mostMissedQuestions();
  }

  /** Arms or disarms a held item before the player sees the next question. */
  toggleDoubleDown(): boolean | null {
    if (this.status !== 'playing' || this.session.current
      || this.player.countPowerups(POWERUP_DEFINITIONS.double_down.id) === 0) return null;
    this.player.doubleDownArmed = !this.player.doubleDownArmed;
    return this.player.doubleDownArmed;
  }

  /** Spends a held potion while the prompt is closed and restores up to max HP. */
  useHealingPotion(): number | null {
    if (this.status !== 'playing' || this.session.current
      || !this.player.spendPowerup(POWERUP_DEFINITIONS.healing_potion.id)) return null;
    return this.player.heal(HEALING_POTION_HEAL);
  }

  /** Shows review only after a loss with unfinished practice cards. */
  get canReview(): boolean {
    return this.status === 'lost' && this.session.missedQuestionIds.size > 0 && !this.review?.complete;
  }

  /** Starts or resumes the optional review of cards missed in this run. */
  startReview(): ReviewRun | null {
    if (!this.canReview) return null;
    this.review ??= new ReviewRun(this.session, { rng: this.rng, now: this.now, onProgress: this.onProgress });
    return this.review;
  }

  /** Ends play at any point. Only already confirmed answers count. */
  end(): void {
    if (this.status !== 'playing') return;
    this.status = 'ended';
    this.pending = null;
    this.session.cancel();
    this.onCheckpoint?.(this.mode, null);
  }

  /**
   * Tries one step. Bumping an enemy, a locked door, or an unlocked exit sets
   * `pending`. Throws while a question is pending or after the run ends,
   * since the game is turn-based.
   */
  move(direction: Direction): MoveResult {
    if (this.status !== 'playing' || this.pending) {
      throw new Error('Cannot move while a question is pending or after the run ends.');
    }
    const result = movePlayer(this.floor, direction);
    if (result.type === 'enemy') {
      this.pending = { kind: 'fight', target: result.enemy };
    } else if (result.type === 'door') {
      this.pending = { kind: 'door', door: result.door };
    } else if (result.type === 'chest') {
      this.pending = { kind: 'chest', chest: result.chest };
    } else if (result.type === 'exit') {
      this.pending = { kind: 'exit' };
    }
    return result;
  }

  /** Applies the confirmed grade of the question asked for `pending`. */
  answer(correct: boolean): AnswerOutcome {
    const pending = this.pending;
    if (!pending) {
      throw new Error('No question is pending.');
    }
    this.questionsAnswered += 1;
    if (correct) {
      this.correctCount += 1;
    }
    if (pending.kind === 'fight') {
      return this.answerFight(pending.target, correct);
    }
    // Locks and exits ask once per bump and do not cost HP.
    this.pending = null;
    const { levelsGained } = this.player.scoreAnswer(correct);
    if (pending.kind === 'door') {
      if (correct) {
        unlockDoor(pending.door);
      }
      return { kind: 'door', correct, levelsGained };
    }
    if (pending.kind === 'chest') {
      const reward = correct ? this.awardPowerup() : null;
      if (reward) collectChest(this.floor, pending.chest);
      return { kind: 'chest', correct, levelsGained, reward };
    }
    const healed = correct ? this.clearFloor() : 0;
    return { kind: 'exit', correct, levelsGained, healed };
  }

  get summary(): RunSummary {
    return {
      mode: this.mode,
      status: this.status,
      won: this.status === 'won',
      floorsCleared: this.floorsCleared,
      totalFloors: this.totalFloors,
      questionsAnswered: this.questionsAnswered,
      correctCount: this.correctCount,
      accuracy: this.questionsAnswered === 0 ? 0 : this.correctCount / this.questionsAnswered,
      level: this.player.level,
    };
  }

  /** The fight stays pending until one side is defeated. */
  private answerFight(target: FloorEnemy, correct: boolean): AnswerOutcome {
    const combat = resolveAnswer(this.player, target.enemy, correct, this.floorNumber, this.rng);
    let healed = 0;
    let rewards: Powerup[] = [];
    if (combat.enemyDefeated) {
      defeatEnemy(this.floor, target);
      this.pending = null;
      if (target.role !== 'main') {
        healed = this.player.heal(target.role === 'review' ? REVIEW_ENEMY_HEAL : OPTIONAL_ENEMY_HEAL);
      }
      if (target.enemy.tier === 'boss') {
        rewards = Array.from({ length: BOSS_POWERUP_REWARD_COUNT }, () => this.awardPowerup());
      }
    } else if (combat.playerDefeated) {
      this.pending = null;
      this.status = 'lost';
      this.onCheckpoint?.(this.mode, null);
    }
    return { kind: 'fight', target, combat, healed, rewards };
  }

  /** Rolls equally among the available powerups and adds the item to inventory. */
  private awardPowerup(): Powerup {
    const choices = Object.values(POWERUP_DEFINITIONS);
    const reward = new Powerup(choices[Math.floor(this.rng() * choices.length)]!);
    this.player.inventory.push(reward);
    return reward;
  }

  /** Heals, then wins the run on the last floor or loads the next one. Returns the HP healed. */
  private clearFloor(): number {
    const visit = this.debugFloors?.get(this.floorNumber);
    let healed = 0;
    if (!visit?.cleared) {
      healed = this.player.heal(FLOOR_CLEAR_HEAL);
      this.floorsCleared += 1;
      if (visit) visit.cleared = true;
    }
    if (this.floorNumber === this.totalFloors) {
      this.status = 'won';
      this.onCheckpoint?.(this.mode, null);
    } else {
      this.enterFloor(this.floorNumber + 1);
    }
    return healed;
  }

  /** Leaves the current floor and reuses the destination if it was visited in debug mode. */
  private enterFloor(floorNumber: number): void {
    const previous = this.debugFloors?.get(this.floorNumber);
    if (previous) previous.pending = this.pending;
    this.currentFloorNumber = floorNumber;
    this.floor = this.loadFloor(floorNumber);
    this.pending = this.debugFloors?.get(floorNumber)?.pending ?? null;
  }

  /** Generates only the floor the player is about to enter. */
  private loadFloor(floorNumber: number): Floor {
    const visited = this.debugFloors?.get(floorNumber);
    if (visited) return visited.floor;
    const isBossFloor = this.mode === 'endless'
      ? floorNumber % BOSS_FLOOR_INTERVAL === 0
      : floorNumber === this.totalFloors;
    const includeReviewEnemies = this.session.mostMissedQuestions().length > 0;
    const definition = this.floorOverrides?.[floorNumber - 1]
      ?? generateFloor(floorNumber, isBossFloor, this.rng, includeReviewEnemies);
    const floor = parseFloor(definition, ENEMY_LEGEND, { includeReviewEnemies });
    this.debugFloors?.set(floorNumber, { floor, pending: null, cleared: false });
    this.onCheckpoint?.(this.mode, this.captureEntryState(definition, includeReviewEnemies));
    return floor;
  }

  /** Captures player values apart from live floor instances and later mutations. */
  private captureEntryState(definition: FloorDefinition, includeReviewEnemies: boolean): RunCheckpoint {
    const { hp, maxHp, xp, streak, weapon, armor, inventory, doubleDownArmed } = this.player;
    return {
      mode: this.mode,
      setId: this.session.questionSets.length === 1 ? this.session.questionSet.id : undefined,
      questionSets: [...this.session.questionSets],
      floorNumber: this.floorNumber,
      totalFloors: this.totalFloors,
      definition: { id: definition.id, map: [...definition.map] },
      includeReviewEnemies,
      floorsCleared: this.floorsCleared,
      questionsAnswered: this.questionsAnswered,
      correctCount: this.correctCount,
      missedQuestionIds: [...this.session.missedQuestionIds],
      player: {
        hp, maxHp, xp, streak, doubleDownArmed,
        equipment: { weapon: { ...weapon }, armor: { ...armor } },
        inventory: inventory.map((item) => ({ ...item })),
      },
    };
  }

  /** Restores the run and player as they were on entering the saved floor. */
  private restoreEntryState(checkpoint: RunCheckpoint): void {
    this.floorsCleared = checkpoint.floorsCleared;
    this.questionsAnswered = checkpoint.questionsAnswered;
    this.correctCount = checkpoint.correctCount;
    this.session.answeredCount = this.questionsAnswered;
    this.session.correctCount = this.correctCount;
    for (const id of checkpoint.missedQuestionIds) this.session.missedQuestionIds.add(id);
    const { hp, maxHp, xp, streak, doubleDownArmed, equipment, inventory } = checkpoint.player;
    this.player.hp = hp;
    this.player.maxHp = maxHp;
    this.player.xp = xp;
    this.player.streak = streak;
    this.player.doubleDownArmed = doubleDownArmed;
    this.player.weapon = new Weapon(equipment.weapon);
    this.player.armor = new Armor(equipment.armor);
    this.player.inventory = inventory.map((item) => new Powerup(item));
  }
}
