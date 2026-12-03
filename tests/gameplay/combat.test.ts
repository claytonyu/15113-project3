import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depthDamageBonus, resolveAnswer, rollWeapon, wrongAnswerDamage } from '../../src/gameplay/combat.ts';
import { Player } from '../../src/gameplay/player.ts';
import type { Rng } from '../../src/shared/random.ts';
import { Armor, Enemy, Weapon } from '../../src/model/gameObjects.ts';
import {
  ARMOR_DEFINITIONS,
  DEPTH_DAMAGE_STEP,
  ENEMY_DEFINITIONS,
  PLAYER_START_HP,
  STREAK_SHIELD_THRESHOLD,
  WEAPON_DEFINITIONS,
  XP_PER_CORRECT_ANSWER,
  XP_PER_LEVEL,
} from '../../src/config.ts';

/** Returns the given values in order and fails the test if combat draws more than expected. */
function sequence(...values: number[]): Rng & { remaining: () => number } {
  let i = 0;
  const rng = () => {
    if (i >= values.length) throw new Error('rng called more times than expected');
    return values[i++]!;
  };
  return Object.assign(rng, { remaining: () => values.length - i });
}

const sword = new Weapon(WEAPON_DEFINITIONS.starter_sword);
// Draw values just below and at each chance, so the tests follow the config values.
const MISS = sword.missChance / 2;
const NOT_MISS = sword.missChance;
const DOUBLE = sword.doubleChance / 2;
const NOT_DOUBLE = sword.doubleChance;
/** Any draw at or above 0 fails a 0% dodge, which is the starting armor. */
const NO_DODGE = 0.5;

test('rollWeapon misses first, then checks double, then hits', () => {
  assert.deepEqual(rollWeapon(sword, sequence(MISS)), { roll: 'miss', damage: 0 });
  assert.deepEqual(rollWeapon(sword, sequence(NOT_MISS, DOUBLE)), { roll: 'double', damage: sword.damage * 2 });
  assert.deepEqual(rollWeapon(sword, sequence(NOT_MISS, NOT_DOUBLE)), { roll: 'hit', damage: sword.damage });
});

test('rollWeapon reads the weapon instance values', () => {
  const heavy = new Weapon({ ...WEAPON_DEFINITIONS.starter_sword, damage: 3, missChance: 0, doubleChance: 1 });
  assert.deepEqual(rollWeapon(heavy, sequence(0, 0.99)), { roll: 'double', damage: 6 });
});

test('depth bonus rises by 1 every DEPTH_DAMAGE_STEP floors, starting at 0 on floor 1', () => {
  assert.equal(depthDamageBonus(1), 0);
  assert.equal(depthDamageBonus(DEPTH_DAMAGE_STEP), 0);
  assert.equal(depthDamageBonus(DEPTH_DAMAGE_STEP + 1), 1);
  assert.equal(depthDamageBonus(2 * DEPTH_DAMAGE_STEP), 1);
  assert.equal(depthDamageBonus(2 * DEPTH_DAMAGE_STEP + 1), 2);
});

test('wrong-answer damage is the enemy baseDamage plus the depth bonus', () => {
  for (const def of Object.values(ENEMY_DEFINITIONS)) {
    const enemy = new Enemy(def);
    assert.equal(wrongAnswerDamage(enemy, 1), def.baseDamage);
    assert.equal(wrongAnswerDamage(enemy, DEPTH_DAMAGE_STEP + 1), def.baseDamage + 1);
  }
});

test('a correct hit removes hits, gives XP, and raises the streak', () => {
  const player = new Player();
  const enemy = new Enemy(ENEMY_DEFINITIONS.medium_b);
  const rng = sequence(NOT_MISS, NOT_DOUBLE);
  const result = resolveAnswer(player, enemy, true, 1, rng);
  assert.equal(rng.remaining(), 0);
  assert.deepEqual(result, {
    correct: true,
    roll: 'hit',
    rolls: ['hit'],
    strikeDamage: [sword.damage],
    doubleDown: false,
    damageDealt: sword.damage,
    hpLost: 0,
    dodged: false,
    shieldUsed: false,
    xpGained: XP_PER_CORRECT_ANSWER,
    levelsGained: 0,
    enemyDefeated: false,
    playerDefeated: false,
  });
  assert.equal(enemy.hitsRemaining, ENEMY_DEFINITIONS.medium_b.hits - sword.damage);
  assert.equal(player.xp, XP_PER_CORRECT_ANSWER);
  assert.equal(player.streak, 1);
  assert.equal(player.hp, PLAYER_START_HP);
});

test('a weapon miss deals no damage but still counts as correct for XP and streak', () => {
  const player = new Player();
  const enemy = new Enemy(ENEMY_DEFINITIONS.small);
  const result = resolveAnswer(player, enemy, true, 1, sequence(MISS));
  assert.equal(result.roll, 'miss');
  assert.equal(result.damageDealt, 0);
  assert.equal(result.enemyDefeated, false);
  assert.equal(enemy.hitsRemaining, ENEMY_DEFINITIONS.small.hits);
  assert.equal(player.xp, XP_PER_CORRECT_ANSWER);
  assert.equal(player.streak, 1);
});

test('a double hit deals twice the damage and hits remaining never go below 0', () => {
  const player = new Player();
  const enemy = new Enemy(ENEMY_DEFINITIONS.small);
  const result = resolveAnswer(player, enemy, true, 1, sequence(NOT_MISS, DOUBLE));
  assert.equal(result.roll, 'double');
  assert.equal(result.damageDealt, sword.damage * 2);
  assert.equal(enemy.hitsRemaining, 0);
  assert.equal(result.enemyDefeated, true);
});

test('a correct answer that crosses a level boundary reports the level-up', () => {
  const player = new Player();
  player.xp = XP_PER_LEVEL - XP_PER_CORRECT_ANSWER;
  const result = resolveAnswer(player, new Enemy(ENEMY_DEFINITIONS.boss), true, 1, sequence(NOT_MISS, NOT_DOUBLE));
  assert.equal(result.levelsGained, 1);
  assert.equal(player.level, 2);
});

test('a wrong answer costs baseDamage plus depth bonus and resets the streak', () => {
  const player = new Player();
  player.streak = STREAK_SHIELD_THRESHOLD - 1;
  const enemy = new Enemy(ENEMY_DEFINITIONS.large);
  const floor = DEPTH_DAMAGE_STEP + 1;
  const rng = sequence(NO_DODGE);
  const result = resolveAnswer(player, enemy, false, floor, rng);
  assert.equal(rng.remaining(), 0);
  const expectedLoss = ENEMY_DEFINITIONS.large.baseDamage + 1;
  assert.deepEqual(result, {
    correct: false,
    roll: null,
    rolls: [],
    strikeDamage: [],
    doubleDown: false,
    damageDealt: 0,
    hpLost: expectedLoss,
    dodged: false,
    shieldUsed: false,
    xpGained: 0,
    levelsGained: 0,
    enemyDefeated: false,
    playerDefeated: false,
  });
  assert.equal(player.hp, PLAYER_START_HP - expectedLoss);
  assert.equal(player.streak, 0);
  assert.equal(player.xp, 0);
  assert.equal(enemy.hitsRemaining, ENEMY_DEFINITIONS.large.hits);
});

test('armor dodge cancels the HP loss but still resets the streak', () => {
  const armor = new Armor({ ...ARMOR_DEFINITIONS.none, dodgeChance: 0.5 });
  const player = new Player(undefined, armor);
  player.streak = 2;
  const enemy = new Enemy(ENEMY_DEFINITIONS.small);
  const dodged = resolveAnswer(player, enemy, false, 1, sequence(0.49));
  assert.equal(dodged.dodged, true);
  assert.equal(dodged.hpLost, 0);
  assert.equal(player.hp, PLAYER_START_HP);
  assert.equal(player.streak, 0);
  const hit = resolveAnswer(player, enemy, false, 1, sequence(0.5));
  assert.equal(hit.dodged, false);
  assert.equal(hit.hpLost, ENEMY_DEFINITIONS.small.baseDamage);
});

test('the starting armor never dodges', () => {
  const player = new Player();
  const result = resolveAnswer(player, new Enemy(ENEMY_DEFINITIONS.small), false, 1, sequence(0));
  assert.equal(result.dodged, false);
});

test('streak shield cancels the HP loss without a dodge roll and resets the streak', () => {
  const player = new Player();
  player.streak = STREAK_SHIELD_THRESHOLD;
  const enemy = new Enemy(ENEMY_DEFINITIONS.boss);
  const result = resolveAnswer(player, enemy, false, 1, sequence());
  assert.equal(result.shieldUsed, true);
  assert.equal(result.dodged, false);
  assert.equal(result.hpLost, 0);
  assert.equal(player.hp, PLAYER_START_HP);
  assert.equal(player.streak, 0);
  assert.equal(player.shieldActive, false);
});

test('the streak shield becomes active after STREAK_SHIELD_THRESHOLD correct answers', () => {
  const player = new Player();
  const enemy = new Enemy({ ...ENEMY_DEFINITIONS.boss, hits: STREAK_SHIELD_THRESHOLD + 1 });
  for (let i = 0; i < STREAK_SHIELD_THRESHOLD; i++) {
    // Misses keep the enemy alive while still building the streak.
    resolveAnswer(player, enemy, true, 1, sequence(MISS));
  }
  assert.equal(player.streak, STREAK_SHIELD_THRESHOLD);
  assert.equal(resolveAnswer(player, enemy, false, 1, sequence()).shieldUsed, true);
});

test('a wrong answer that empties HP reports the player defeated', () => {
  const player = new Player();
  player.hp = ENEMY_DEFINITIONS.small.baseDamage;
  const result = resolveAnswer(player, new Enemy(ENEMY_DEFINITIONS.small), false, 1, sequence(NO_DODGE));
  assert.equal(result.playerDefeated, true);
  assert.equal(player.hp, 0);
});

test('a fight loops until the enemy is defeated', () => {
  const player = new Player();
  const enemy = new Enemy({ ...ENEMY_DEFINITIONS.medium_a, hits: 2 * sword.damage });
  // wrong, correct miss, correct hit, correct hit
  const rng = sequence(NO_DODGE, MISS, NOT_MISS, NOT_DOUBLE, NOT_MISS, NOT_DOUBLE);
  const answers = [false, true, true, true];
  const results = answers.map((correct) => resolveAnswer(player, enemy, correct, 1, rng));
  assert.equal(rng.remaining(), 0);
  assert.deepEqual(results.map((r) => r.enemyDefeated), [false, false, false, true]);
  assert.equal(player.hp, PLAYER_START_HP - ENEMY_DEFINITIONS.medium_a.baseDamage);
  assert.equal(player.streak, 3);
});

test('resolving an answer after the fight is over throws', () => {
  const player = new Player();
  const enemy = new Enemy(ENEMY_DEFINITIONS.small);
  enemy.hitsRemaining = 0;
  assert.throws(() => resolveAnswer(player, enemy, true, 1, sequence()));
  const live = new Enemy(ENEMY_DEFINITIONS.small);
  player.hp = 0;
  assert.throws(() => resolveAnswer(player, live, false, 1, sequence()));
});
