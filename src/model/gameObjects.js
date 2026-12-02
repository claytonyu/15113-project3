/**
 * Shared game object types (GAMEPLAY.md > Game Object Model).
 * Each class is built from a definition in config.js. Game logic reads
 * these properties and never branches on a specific enemy or item id.
 */

/** Enemy tiers from weakest to strongest. Rules like "medium or larger" compare positions here. */
export const ENEMY_TIERS = ['small', 'medium', 'large', 'boss'];

/** Returns true if `tier` is the same as or stronger than `minTier`. */
export function isTierAtLeast(tier, minTier) {
  return ENEMY_TIERS.indexOf(tier) >= ENEMY_TIERS.indexOf(minTier);
}

/** One enemy on a floor. Each instance tracks its own remaining hits. */
export class Enemy {
  constructor({ id, name, tier, hits, baseDamage, sprite }) {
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
export class Weapon {
  constructor({ id, name, damage, missChance, doubleChance }) {
    this.id = id;
    this.name = name;
    this.damage = damage;
    this.missChance = missChance;
    this.doubleChance = doubleChance;
  }
}

/** An armor instance. Its dodge chance applies when the player would lose HP. */
export class Armor {
  constructor({ id, name, dodgeChance }) {
    this.id = id;
    this.name = name;
    this.dodgeChance = dodgeChance;
  }
}

/** An inventory item. v1 has one powerup, double-down. */
export class Powerup {
  constructor({ id, name }) {
    this.id = id;
    this.name = name;
  }
}
