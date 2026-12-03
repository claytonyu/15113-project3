/**
 * Every tunable value from specs/PARAMETERS.md, in one place.
 * Game code imports from here and never hard-codes these values.
 * "Proposed" values in the spec are starting guesses meant to be tweaked.
 */
import type {
  ArmorDefinition,
  EnemyDefinition,
  EnemyTier,
  PowerupDefinition,
  WeaponDefinition,
} from './model/gameObjects.ts';

// Run structure
export const BOSS_FLOOR_INTERVAL = 10;
export const SPRINT_FLOORS = 7;
export const RUN_TARGET_MINUTES = 15;
export const FLOOR_QUESTIONS_MIN = 3;
export const FLOOR_QUESTIONS_MAX = 5;
export const FLOOR_QUESTION_GROWTH_INTERVAL = 3;
export const FLOOR_QUESTION_BUDGET_CAP = 16;
export const FLOOR_MAIN_ROOMS_MIN = 3;
export const FLOOR_MAIN_ROOMS_MAX = 6;
export const FLOOR_ROOM_GROWTH_INTERVAL = 5;
export const FLOOR_ROOM_COLUMN_TILES = 8;
export const FLOOR_START_HEIGHT_TILES = 16;
export const FLOOR_HEIGHT_GROWTH_TILES = 2;
export const FLOOR_WIDTH_TILES = FLOOR_ROOM_COLUMN_TILES * FLOOR_MAIN_ROOMS_MAX;
export const FLOOR_HEIGHT_TILES = FLOOR_START_HEIGHT_TILES
  + (FLOOR_MAIN_ROOMS_MAX - FLOOR_MAIN_ROOMS_MIN) * FLOOR_HEIGHT_GROWTH_TILES;
export const OPTIONAL_ROOMS_MIN = 1;
export const OPTIONAL_ROOMS_MAX = 2;
export const MIN_TAP_TARGET_PX = 64;

// Questions and grading
export const CORRECT_TO_ADVANCE = 2;
export const MC_OPTION_COUNT = 4;
export const FUZZY_MAX_EDIT_RATIO = 0.15;
export const FUZZY_IGNORE_CASE = true;
export const FUZZY_TRIM_WHITESPACE = true;
export const SR_PERFORMANCE_SHARE = 0.8;
export const SR_PRIOR_MISSES = 1;
export const SR_PRIOR_ATTEMPTS = 4;
export const SR_MISS_RATE_WEIGHT = 4;
export const SR_STREAK_DAMPING = 0.5;
export const SR_LAST_MISS_BONUS = 1.5;
export const SR_UNSEEN_WEIGHT = 3;
export const SR_COVERAGE_BONUS_CAP = 1;
export const SR_REVIEW_RANK_BONUS = 1;

// Player
export const PLAYER_START_HP = 10;
export const XP_PER_CORRECT_ANSWER = 1;
export const XP_PER_LEVEL = 10;
export const LEVEL_UP_MAX_HP_GAIN = 2;
export const FLOOR_CLEAR_HEAL = 2;

// Combat
export const DEPTH_DAMAGE_STEP = 3;
export const DOUBLE_DOWN_ROLLS = 2;
export const DOUBLE_DOWN_WRONG_MULTIPLIER = 2;
export const DOUBLE_DOWN_MIN_ENEMY_TIER: EnemyTier = 'medium';
export const DOUBLE_DOWN_KEY = 'q';
export const BOSS_POWERUP_REWARD_COUNT = 1;
export const CHESTS_PER_FLOOR_MIN = 1;
export const CHESTS_PER_FLOOR_MAX = 2;
export const STREAK_SHIELD_THRESHOLD = 5;
export const OPTIONAL_ENEMY_HEAL = 0.5;
export const REVIEW_ENEMY_HEAL = 1;
export const HEALING_POTION_HEAL = 3;

// Review run and statistics
export const REVIEW_CORRECT_NEEDED = 2;
export const STATS_GRAPH_WINDOW = 50;
export const ANSWER_LOG_MAX = 1000;

// Enemy and equipment definitions (per-object properties, keyed by id).
// Names and sprites are placeholders until the "unique enemies" step.
export const ENEMY_DEFINITIONS = {
  small: { id: 'small', name: 'Small enemy', tier: 'small', hits: 1, baseDamage: 1, sprite: 'placeholder' },
  medium_a: { id: 'medium_a', name: 'Medium enemy A', tier: 'medium', hits: 2, baseDamage: 1, sprite: 'placeholder' },
  medium_b: { id: 'medium_b', name: 'Medium enemy B', tier: 'medium', hits: 3, baseDamage: 1, sprite: 'placeholder' },
  large: { id: 'large', name: 'Large enemy', tier: 'large', hits: 4, baseDamage: 2, sprite: 'placeholder' },
  boss: { id: 'boss', name: 'Boss', tier: 'boss', hits: 8, baseDamage: 2, sprite: 'placeholder' },
} satisfies Record<string, EnemyDefinition>;

export const WEAPON_DEFINITIONS = {
  starter_sword: { id: 'starter_sword', name: 'Starter sword', damage: 1, missChance: 0.10, doubleChance: 0.05 },
} satisfies Record<string, WeaponDefinition>;

export const ARMOR_DEFINITIONS = {
  none: { id: 'none', name: 'No armor', dodgeChance: 0.0 },
} satisfies Record<string, ArmorDefinition>;

export const POWERUP_DEFINITIONS = {
  double_down: { id: 'double_down', name: 'Double-down' },
  healing_potion: { id: 'healing_potion', name: 'Healing potion' },
} satisfies Record<string, PowerupDefinition>;
