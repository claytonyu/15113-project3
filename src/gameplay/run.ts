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
import { BOSS_FLOOR_INTERVAL, FLOOR_CLEAR_HEAL, SPRINT_FLOORS } from '../config.ts';
import { ENEMY_LEGEND } from '../data/floors.ts';
import { SAMPLE_SET } from '../data/sampleSet.ts';
import { parseFloor, type Direction, type Door, type Floor, type FloorDefinition, type FloorEnemy } from '../model/floor.ts';
import { resolveAnswer, type CombatResult } from './combat.ts';
import { generateFloor } from './floorGeneration.ts';
import { defeatEnemy, movePlayer, unlockDoor, type MoveResult } from './movement.ts';
import { Player } from './player.ts';
import { QuizSession } from '../learning/quizSession.ts';
import type { Rng } from '../shared/random.ts';

export type RunMode = 'sprint' | 'endless';
export type RunStatus = 'playing' | 'won' | 'lost' | 'ended';
export type FloorOffset = -1 | 1;

/** The bump waiting for an answer. */
export type Interaction =
  | { kind: 'fight'; target: FloorEnemy }
  | { kind: 'door'; door: Door }
  | { kind: 'exit' };

/** What one answer did, so the UI can show feedback. */
export type AnswerOutcome =
  | { kind: 'fight'; target: FloorEnemy; combat: CombatResult }
  | { kind: 'door'; correct: boolean; levelsGained: number }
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
  private readonly floorOverrides?: readonly FloorDefinition[];
  private readonly debugFloors: Map<number, DebugFloorVisit> | null;

  constructor(options: RunOptions = {}) {
    this.mode = options.mode ?? 'sprint';
    this.debug = options.debug ?? false;
    this.debugFloors = this.debug ? new Map() : null;
    if (options.floors && (this.mode === 'endless' || options.floors.length === 0)) {
      throw new Error('An explicit floor sequence must be a non-empty sprint.');
    }
    this.floorOverrides = options.floors?.slice();
    this.totalFloors = this.mode === 'endless' ? null : (this.floorOverrides?.length ?? SPRINT_FLOORS);
    this.rng = options.rng ?? Math.random;
    this.session = new QuizSession(SAMPLE_SET, { rng: this.rng, now: options.now });
    this.floor = this.loadFloor(1);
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

  /** Ends play at any point. Only already confirmed answers count. */
  end(): void {
    if (this.status !== 'playing') return;
    this.status = 'ended';
    this.pending = null;
    this.session.cancel();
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
    // Doors and exits cost no HP and ask once per bump, so the player can walk away.
    this.pending = null;
    const { levelsGained } = this.player.scoreAnswer(correct);
    if (pending.kind === 'door') {
      if (correct) {
        unlockDoor(pending.door);
      }
      return { kind: 'door', correct, levelsGained };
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
    if (combat.enemyDefeated) {
      defeatEnemy(this.floor, target);
      this.pending = null;
    } else if (combat.playerDefeated) {
      this.pending = null;
      this.status = 'lost';
    }
    return { kind: 'fight', target, combat };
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
    } else {
      this.enterFloor(this.floorNumber + 1);
    }
    return healed;
  }

  /** Leaves the current floor and reuses the destination if it was visited in debug mode. */
  private enterFloor(floorNumber: number): void {
    const previous = this.debugFloors?.get(this.floorNumber);
    if (previous) previous.pending = this.pending;
    this.floor = this.loadFloor(floorNumber);
    this.pending = this.debugFloors?.get(floorNumber)?.pending ?? null;
    this.currentFloorNumber = floorNumber;
  }

  /** Generates only the floor the player is about to enter. */
  private loadFloor(floorNumber: number): Floor {
    const visited = this.debugFloors?.get(floorNumber);
    if (visited) return visited.floor;
    const isBossFloor = this.mode === 'endless'
      ? floorNumber % BOSS_FLOOR_INTERVAL === 0
      : floorNumber === this.totalFloors;
    const definition = this.floorOverrides?.[floorNumber - 1]
      ?? generateFloor(floorNumber, isBossFloor, this.rng);
    const floor = parseFloor(definition, ENEMY_LEGEND, { includeReviewEnemies: false });
    this.debugFloors?.set(floorNumber, { floor, pending: null, cleared: false });
    return floor;
  }
}
