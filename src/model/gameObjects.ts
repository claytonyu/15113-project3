/**
 * Shared game object types (GAMEPLAY.md > Game Object Model).
 * Each class is built from a definition in config.ts. Game logic reads
 * these properties and never branches on a specific enemy or item id.
 */

/** Enemy tiers from weakest to strongest. Rules like "medium or larger" compare positions here. */
export const ENEMY_TIERS = ['small', 'medium', 'large', 'boss'] as const;

export type EnemyTier = (typeof ENEMY_TIERS)[number];

/** Returns true if `tier` is the same as or stronger than `minTier`. */
export function isTierAtLeast(tier: EnemyTier, minTier: EnemyTier): boolean {
  return ENEMY_TIERS.indexOf(tier) >= ENEMY_TIERS.indexOf(minTier);
}

/** The properties every enemy type shares. One definition per enemy type. */
export interface EnemyDefinition {
  id: string;
  name: string;
  tier: EnemyTier;
  /** Hits needed to defeat this enemy. */
  hits: number;
  /** HP the player loses on a wrong answer on floor 1, before depth scaling. */
  baseDamage: number;
  sprite: string;
}

export interface WeaponDefinition {
  id: string;
  name: string;
  /** Hits dealt by a normal correct answer. */
  damage: number;
  /** Chance a roll deals no damage. */
  missChance: number;
  /** Chance a roll deals double damage. */
  doubleChance: number;
}

export interface ArmorDefinition {
  id: string;
  name: string;
  /** Chance to dodge HP loss. */
  dodgeChance: number;
}

export interface PowerupDefinition {
  id: string;
  name: string;
}

/** One enemy on a floor. Each instance tracks its own remaining hits. */
export class Enemy implements EnemyDefinition {
  id: string;
  name: string;
  tier: EnemyTier;
  hits: number;
  baseDamage: number;
  sprite: string;
  hitsRemaining: number;

  constructor({ id, name, tier, hits, baseDamage, sprite }: EnemyDefinition) {
    this.id = id;
    this.name = name;
    this.tier = tier;
    this.hits = hits;
    this.baseDamage = baseDamage;
    this.sprite = sprite;
    this.hitsRemaining = hits;
  }
}

/** A weapon instance. Two weapons of the same kind may carry different values. */
export class Weapon implements WeaponDefinition {
  id: string;
  name: string;
  damage: number;
  missChance: number;
  doubleChance: number;

  constructor({ id, name, damage, missChance, doubleChance }: WeaponDefinition) {
    this.id = id;
    this.name = name;
    this.damage = damage;
    this.missChance = missChance;
    this.doubleChance = doubleChance;
  }
}

/** An armor instance. Its dodge chance applies when the player would lose HP. */
export class Armor implements ArmorDefinition {
  id: string;
  name: string;
  dodgeChance: number;

  constructor({ id, name, dodgeChance }: ArmorDefinition) {
    this.id = id;
    this.name = name;
    this.dodgeChance = dodgeChance;
  }
}

/** An inventory item. v1 has two powerups, double-down and healing potion. */
export class Powerup implements PowerupDefinition {
  id: string;
  name: string;

  constructor({ id, name }: PowerupDefinition) {
    this.id = id;
    this.name = name;
  }
}
