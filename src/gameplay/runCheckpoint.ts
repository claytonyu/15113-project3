/** Data required to restart a run at the entrance of its saved floor. */
import type { FloorDefinition } from '../model/floor.ts';
import type { ArmorDefinition, PowerupDefinition, WeaponDefinition } from '../model/gameObjects.ts';
import type { QuestionSet } from '../model/question.ts';
import type { RunMode } from './run.ts';

export interface RunCheckpoint {
  mode: RunMode;
  /** Identifies a single-set run. Older saves without it used the bundled set. */
  setId?: string;
  /** Original card contents for new or upgraded checkpoints. */
  questionSets?: QuestionSet[];
  floorNumber: number;
  totalFloors: number | null;
  definition: FloorDefinition;
  includeReviewEnemies: boolean;
  floorsCleared: number;
  questionsAnswered: number;
  correctCount: number;
  missedQuestionIds: string[];
  player: {
    hp: number;
    maxHp: number;
    xp: number;
    streak: number;
    equipment: { weapon: WeaponDefinition; armor: ArmorDefinition };
    inventory: PowerupDefinition[];
    doubleDownArmed: boolean;
  };
}
