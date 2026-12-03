/** Data required to restart a run at the entrance of its saved floor. */
import type { FloorDefinition } from '../model/floor.ts';
import type { ArmorDefinition, PowerupDefinition, WeaponDefinition } from '../model/gameObjects.ts';
import type { RunMode } from './run.ts';

export interface RunCheckpoint {
  mode: RunMode;
  /** Older saves omit this field and use the bundled set. */
  setId?: string;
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
