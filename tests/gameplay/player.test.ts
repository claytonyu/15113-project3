import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../../src/gameplay/player.ts';
import { Armor, Weapon } from '../../src/model/gameObjects.ts';
import {
  ARMOR_DEFINITIONS,
  FLOOR_CLEAR_HEAL,
  LEVEL_UP_MAX_HP_GAIN,
  OPTIONAL_ENEMY_HEAL,
  PLAYER_START_HP,
  REVIEW_ENEMY_HEAL,
  STREAK_SHIELD_THRESHOLD,
  WEAPON_DEFINITIONS,
  XP_PER_LEVEL,
} from '../../src/config.ts';

test('a new player starts with full HP, level 1, starter equipment, and nothing else', () => {
  const player = new Player();
  assert.equal(player.hp, PLAYER_START_HP);
  assert.equal(player.maxHp, PLAYER_START_HP);
  assert.equal(player.xp, 0);
  assert.equal(player.level, 1);
  assert.equal(player.streak, 0);
  assert.deepEqual(player.inventory, []);
  assert.deepEqual({ ...player.weapon }, { ...WEAPON_DEFINITIONS.starter_sword });
  assert.deepEqual({ ...player.armor }, { ...ARMOR_DEFINITIONS.none });
  assert.ok(player.weapon instanceof Weapon);
  assert.ok(player.armor instanceof Armor);
});

test('two players do not share equipment or inventory', () => {
  const a = new Player();
  const b = new Player();
  assert.notEqual(a.weapon, b.weapon);
  assert.notEqual(a.inventory, b.inventory);
});

test('equipment can be passed in', () => {
  const weapon = new Weapon({ ...WEAPON_DEFINITIONS.starter_sword, damage: 3 });
  const armor = new Armor({ ...ARMOR_DEFINITIONS.none, dodgeChance: 0.5 });
  const player = new Player(weapon, armor);
  assert.equal(player.weapon, weapon);
  assert.equal(player.armor, armor);
});

test('heal is capped at max HP and returns the HP actually restored', () => {
  const player = new Player();
  player.loseHp(FLOOR_CLEAR_HEAL + 1);
  assert.equal(player.heal(FLOOR_CLEAR_HEAL), FLOOR_CLEAR_HEAL);
  assert.equal(player.hp, PLAYER_START_HP - 1);
  assert.equal(player.heal(FLOOR_CLEAR_HEAL), 1);
  assert.equal(player.hp, player.maxHp);
  assert.equal(player.heal(REVIEW_ENEMY_HEAL), 0);
  assert.equal(player.hp, player.maxHp);
});

test('HP can hold half values from optional enemy heals', () => {
  const player = new Player();
  player.loseHp(3);
  player.heal(OPTIONAL_ENEMY_HEAL);
  assert.equal(player.hp, PLAYER_START_HP - 3 + OPTIONAL_ENEMY_HEAL);
});

test('loseHp stops at 0 and marks the player defeated', () => {
  const player = new Player();
  assert.equal(player.isDefeated, false);
  player.loseHp(PLAYER_START_HP - 1);
  assert.equal(player.isDefeated, false);
  player.loseHp(PLAYER_START_HP);
  assert.equal(player.hp, 0);
  assert.equal(player.isDefeated, true);
});

test('gainXp below a level boundary gains no level', () => {
  const player = new Player();
  assert.equal(player.gainXp(XP_PER_LEVEL - 1), 0);
  assert.equal(player.level, 1);
  assert.equal(player.maxHp, PLAYER_START_HP);
});

test('reaching XP_PER_LEVEL raises max HP and heals the same amount', () => {
  const player = new Player();
  player.loseHp(3);
  player.gainXp(XP_PER_LEVEL - 1);
  assert.equal(player.gainXp(1), 1);
  assert.equal(player.level, 2);
  assert.equal(player.maxHp, PLAYER_START_HP + LEVEL_UP_MAX_HP_GAIN);
  assert.equal(player.hp, PLAYER_START_HP - 3 + LEVEL_UP_MAX_HP_GAIN);
});

test('level-up at full HP fills the new max HP', () => {
  const player = new Player();
  player.gainXp(XP_PER_LEVEL);
  assert.equal(player.hp, player.maxHp);
});

test('a large XP gain applies every level it crosses', () => {
  const player = new Player();
  assert.equal(player.gainXp(XP_PER_LEVEL * 3), 3);
  assert.equal(player.level, 4);
  assert.equal(player.maxHp, PLAYER_START_HP + 3 * LEVEL_UP_MAX_HP_GAIN);
});

test('streak shield is active from STREAK_SHIELD_THRESHOLD on', () => {
  const player = new Player();
  player.streak = STREAK_SHIELD_THRESHOLD - 1;
  assert.equal(player.shieldActive, false);
  player.streak = STREAK_SHIELD_THRESHOLD;
  assert.equal(player.shieldActive, true);
});
