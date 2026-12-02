import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_TIERS, isTierAtLeast, Enemy, Weapon, Armor, Powerup } from '../src/model/gameObjects.js';
import {
  ENEMY_DEFINITIONS,
  WEAPON_DEFINITIONS,
  ARMOR_DEFINITIONS,
  POWERUP_DEFINITIONS,
  DOUBLE_DOWN_MIN_ENEMY_TIER,
} from '../src/config.js';

test('tiers are ordered small < medium < large < boss', () => {
  assert.deepEqual(ENEMY_TIERS, ['small', 'medium', 'large', 'boss']);
});

test('isTierAtLeast compares tier order', () => {
  for (let i = 0; i < ENEMY_TIERS.length; i++) {
    for (let j = 0; j < ENEMY_TIERS.length; j++) {
      assert.equal(isTierAtLeast(ENEMY_TIERS[i], ENEMY_TIERS[j]), i >= j, `${ENEMY_TIERS[i]} vs ${ENEMY_TIERS[j]}`);
    }
  }
});

test('double-down minimum tier admits medium and larger only', () => {
  assert.equal(isTierAtLeast('small', DOUBLE_DOWN_MIN_ENEMY_TIER), false);
  assert.equal(isTierAtLeast('medium', DOUBLE_DOWN_MIN_ENEMY_TIER), true);
  assert.equal(isTierAtLeast('boss', DOUBLE_DOWN_MIN_ENEMY_TIER), true);
});

test('Enemy copies every definition property and starts with full hits', () => {
  for (const def of Object.values(ENEMY_DEFINITIONS)) {
    const enemy = new Enemy(def);
    for (const [key, value] of Object.entries(def)) {
      assert.equal(enemy[key], value, `${def.id}.${key}`);
    }
    assert.equal(enemy.hitsRemaining, def.hits);
  }
});

test('Enemy instances track hits remaining independently', () => {
  const def = ENEMY_DEFINITIONS.medium_b;
  const a = new Enemy(def);
  const b = new Enemy(def);
  a.hitsRemaining -= 1;
  assert.equal(a.hitsRemaining, def.hits - 1);
  assert.equal(b.hitsRemaining, def.hits);
  assert.equal(def.hits, 3, 'definition is not changed');
  assert.equal('hitsRemaining' in def, false);
});

test('Weapon copies definition properties', () => {
  for (const def of Object.values(WEAPON_DEFINITIONS)) {
    const weapon = new Weapon(def);
    for (const [key, value] of Object.entries(def)) {
      assert.equal(weapon[key], value, `${def.id}.${key}`);
    }
  }
});

test('two weapons of the same kind can carry different values', () => {
  const base = WEAPON_DEFINITIONS.starter_sword;
  const plain = new Weapon(base);
  const better = new Weapon({ ...base, damage: 2, missChance: 0 });
  assert.equal(plain.damage, base.damage);
  assert.equal(better.damage, 2);
  assert.equal(better.missChance, 0);
  assert.equal(better.id, plain.id);
});

test('Armor copies definition properties', () => {
  for (const def of Object.values(ARMOR_DEFINITIONS)) {
    const armor = new Armor(def);
    for (const [key, value] of Object.entries(def)) {
      assert.equal(armor[key], value, `${def.id}.${key}`);
    }
  }
});

test('Powerup copies definition properties', () => {
  for (const def of Object.values(POWERUP_DEFINITIONS)) {
    const powerup = new Powerup(def);
    assert.equal(powerup.id, def.id);
    assert.equal(powerup.name, def.name);
  }
});
