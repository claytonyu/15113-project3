/**
 * The player's run state (GAMEPLAY.md > Combat and Powerups > Player stats):
 * HP, XP and levels, equipment, streak, and inventory.
 * Pure data and rules with no DOM, so combat and the UI can share one object.
 */
import {
  ARMOR_DEFINITIONS,
  LEVEL_UP_MAX_HP_GAIN,
  PLAYER_START_HP,
  STREAK_SHIELD_THRESHOLD,
  WEAPON_DEFINITIONS,
  XP_PER_CORRECT_ANSWER,
  XP_PER_LEVEL,
} from '../config.ts';
import { Armor, Weapon, type Powerup } from '../model/gameObjects.ts';

export class Player {
  /** Can be a half value (for example 7.5), since some heals are 0.5. */
  hp = PLAYER_START_HP;
  maxHp = PLAYER_START_HP;
  /** Running total. The level is derived from it so the two cannot disagree. */
  xp = 0;
  weapon: Weapon;
  armor: Armor;
  /** Correct answers in a row. */
  streak = 0;
  /** Powerups held for use during this run. */
  inventory: Powerup[] = [];
  doubleDownArmed = false;

  /** Counts items of the same type for the powerup controls. */
  countPowerups(id: string): number {
    return this.inventory.filter((item) => item.id === id).length;
  }

  /** Consumes one item if present. */
  spendPowerup(id: string): boolean {
    const index = this.inventory.findIndex((item) => item.id === id);
    if (index === -1) return false;
    this.inventory.splice(index, 1);
    return true;
  }

  /** Equipment can be passed in so tests and later loot can swap it. */
  constructor(
    weapon: Weapon = new Weapon(WEAPON_DEFINITIONS.starter_sword),
    armor: Armor = new Armor(ARMOR_DEFINITIONS.none),
  ) {
    this.weapon = weapon;
    this.armor = armor;
  }

  /** Starts at 1 and rises every XP_PER_LEVEL XP. */
  get level(): number {
    return 1 + Math.floor(this.xp / XP_PER_LEVEL);
  }

  get isDefeated(): boolean {
    return this.hp <= 0;
  }

  /** True while the next wrong answer would cost no HP. */
  get shieldActive(): boolean {
    return this.streak >= STREAK_SHIELD_THRESHOLD;
  }

  /** Restores HP without passing max HP. Returns the HP actually restored, for feedback. */
  heal(amount: number): number {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    return this.hp - before;
  }

  /** Removes HP, stopping at 0 so the HUD never shows negative HP. */
  loseHp(amount: number): void {
    this.hp = Math.max(0, this.hp - amount);
  }

  /**
   * Adds XP and applies any level-ups: each level raises max HP and heals
   * the same amount. Returns the number of levels gained.
   */
  gainXp(amount: number): number {
    const levelBefore = this.level;
    this.xp += amount;
    const levelsGained = this.level - levelBefore;
    if (levelsGained > 0) {
      const gain = levelsGained * LEVEL_UP_MAX_HP_GAIN;
      this.maxHp += gain;
      this.heal(gain);
    }
    return levelsGained;
  }

  /**
   * XP and streak for any graded answer: fights, doors and exits all count.
   * Combat checks the streak shield before calling this, since a wrong
   * answer resets the streak.
   */
  scoreAnswer(correct: boolean): { xpGained: number; levelsGained: number } {
    if (!correct) {
      this.streak = 0;
      return { xpGained: 0, levelsGained: 0 };
    }
    this.streak += 1;
    return { xpGained: XP_PER_CORRECT_ANSWER, levelsGained: this.gainXp(XP_PER_CORRECT_ANSWER) };
  }
}
