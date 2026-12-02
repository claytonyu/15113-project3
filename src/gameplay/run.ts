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
import { FLOOR_CLEAR_HEAL, SPRINT_FLOORS } from '../config.ts';
import { BOSS_FLOORS, ENEMY_LEGEND, NORMAL_FLOORS } from '../data/floors.ts';
import { SAMPLE_SET } from '../data/sampleSet.ts';
import { parseFloor, type Direction, type Door, type Floor, type FloorDefinition, type FloorEnemy } from '../model/floor.ts';
import { resolveAnswer, type CombatResult } from './combat.ts';
import { defeatEnemy, movePlayer, unlockDoor, type MoveResult } from './movement.ts';
import { Player } from './player.ts';
import { QuizSession } from '../learning/quizSession.ts';
import type { Rng } from '../shared/random.ts';

/** Only study sprints for now; endless mode arrives with procedural floors. */
export type RunMode = 'sprint';
export type RunStatus = 'playing' | 'won' | 'lost';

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
  won: boolean;
  floorsCleared: number;
  totalFloors: number;
  questionsAnswered: number;
  correctCount: number;
  /** Correct answers as a fraction from 0 to 1; 0 if nothing was answered. */
  accuracy: number;
  level: number;
}

/** Injectable for tests. The real game passes nothing and stays unseeded. */
export interface RunOptions {
  rng?: Rng;
  /** Milliseconds clock for the quiz session's response times. */
  now?: () => number;
  /** The floors to play in order. Defaults to `sprintFloorSequence`. */
  floors?: FloorDefinition[];
}

/**
 * SPRINT_FLOORS floors: the hand-made normal floors in order (repeating if
 * needed), then a random boss floor last. Procedural floors replace this later.
 */
export function sprintFloorSequence(rng: Rng = Math.random): FloorDefinition[] {
  const floors: FloorDefinition[] = [];
  for (let i = 0; i < SPRINT_FLOORS - 1; i++) {
    floors.push(NORMAL_FLOORS[i % NORMAL_FLOORS.length]!);
  }
  floors.push(BOSS_FLOORS[Math.floor(rng() * BOSS_FLOORS.length)]!);
  return floors;
}

/** Parses a fresh copy of a floor. Review enemies wait for the review step, so they are left out. */
function loadFloor(definition: FloorDefinition): Floor {
  return parseFloor(definition, ENEMY_LEGEND, { includeReviewEnemies: false });
}

export class Run {
  readonly mode: RunMode = 'sprint';
  readonly floors: FloorDefinition[];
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
  private readonly rng: Rng;

  constructor(options: RunOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.session = new QuizSession(SAMPLE_SET, { rng: this.rng, now: options.now });
    this.floors = options.floors ?? sprintFloorSequence(this.rng);
    const first = this.floors[0];
    if (!first) {
      throw new Error('A run needs at least one floor.');
    }
    this.floor = loadFloor(first);
  }

  /** Starts at 1 and feeds depth damage. Stays on the last floor once the run is won. */
  get floorNumber(): number {
    return Math.min(this.floorsCleared + 1, this.floors.length);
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
      won: this.status === 'won',
      floorsCleared: this.floorsCleared,
      totalFloors: this.floors.length,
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
    const healed = this.player.heal(FLOOR_CLEAR_HEAL);
    this.floorsCleared += 1;
    if (this.floorsCleared === this.floors.length) {
      this.status = 'won';
    } else {
      this.floor = loadFloor(this.floors[this.floorsCleared]!);
    }
    return healed;
  }
}
