/**
 * Fight rules (GAMEPLAY.md > Combat and Powerups > Damage rules).
 * One call resolves one graded answer against one enemy. The caller keeps
 * asking questions until the result reports a defeated enemy or player.
 * Rules read enemy, weapon, and armor properties and never check ids.
 */
import { DEPTH_DAMAGE_STEP } from '../config.ts';
import type { Enemy, Weapon } from '../model/gameObjects.ts';
import type { Player } from './player.ts';
import type { Rng } from '../shared/random.ts';

export type WeaponRoll = 'miss' | 'hit' | 'double';

/** What one answer did, so the UI can show feedback. */
export interface CombatResult {
  correct: boolean;
  /** The weapon roll on a correct answer; null on a wrong answer. */
  roll: WeaponRoll | null;
  /** Hits the roll dealt, before stopping at the enemy's remaining hits. */
  damageDealt: number;
  /** HP the hit cost after dodge and shield, before stopping at 0 HP. */
  hpLost: number;
  dodged: boolean;
  shieldUsed: boolean;
  xpGained: number;
  levelsGained: number;
  enemyDefeated: boolean;
  playerDefeated: boolean;
}

/** Checks a miss first, then a double, with separate draws as the spec orders them. */
export function rollWeapon(weapon: Weapon, rng: Rng): { roll: WeaponRoll; damage: number } {
  if (rng() < weapon.missChance) {
    return { roll: 'miss', damage: 0 };
  }
  if (rng() < weapon.doubleChance) {
    return { roll: 'double', damage: weapon.damage * 2 };
  }
  return { roll: 'hit', damage: weapon.damage };
}

/** Extra wrong-answer damage: floors 1 to DEPTH_DAMAGE_STEP add 0, the next DEPTH_DAMAGE_STEP add 1, and so on. */
export function depthDamageBonus(floorNumber: number): number {
  return Math.floor((floorNumber - 1) / DEPTH_DAMAGE_STEP);
}

/** HP a wrong answer to this enemy costs on this floor, before dodge and shield. */
export function wrongAnswerDamage(enemy: Enemy, floorNumber: number): number {
  return enemy.baseDamage + depthDamageBonus(floorNumber);
}

/**
 * Applies one graded answer to the player and enemy (both are changed).
 * `floorNumber` starts at 1. Throws if the fight is already over, since
 * that means the caller kept asking questions after a defeat.
 */
export function resolveAnswer(
  player: Player,
  enemy: Enemy,
  correct: boolean,
  floorNumber: number,
  rng: Rng = Math.random,
): CombatResult {
  if (enemy.hitsRemaining <= 0 || player.isDefeated) {
    throw new Error('The fight is already over.');
  }
  const result: CombatResult = {
    correct,
    roll: null,
    damageDealt: 0,
    hpLost: 0,
    dodged: false,
    shieldUsed: false,
    xpGained: 0,
    levelsGained: 0,
    enemyDefeated: false,
    playerDefeated: false,
  };

  if (correct) {
    const { roll, damage } = rollWeapon(player.weapon, rng);
    result.roll = roll;
    result.damageDealt = damage;
    enemy.hitsRemaining = Math.max(0, enemy.hitsRemaining - damage);
  } else {
    // The shield is checked before armor, so a shielded hit makes no dodge roll.
    if (player.shieldActive) {
      result.shieldUsed = true;
    } else if (rng() < player.armor.dodgeChance) {
      result.dodged = true;
    } else {
      result.hpLost = wrongAnswerDamage(enemy, floorNumber);
      player.loseHp(result.hpLost);
    }
  }

  // After the shield check, since a wrong answer resets the streak. A miss
  // still counts as a correct answer for XP and the streak.
  const { xpGained, levelsGained } = player.scoreAnswer(correct);
  result.xpGained = xpGained;
  result.levelsGained = levelsGained;
  result.enemyDefeated = enemy.hitsRemaining <= 0;
  result.playerDefeated = player.isDefeated;
  return result;
}
