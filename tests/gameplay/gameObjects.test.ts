import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_TIERS, isTierAtLeast, Enemy, Weapon, Armor, Powerup } from '../../src/model/gameObjects.ts';
import type { EnemyDefinition, WeaponDefinition, ArmorDefinition } from '../../src/model/gameObjects.ts';
import {
  ENEMY_DEFINITIONS,
  WEAPON_DEFINITIONS,
  ARMOR_DEFINITIONS,
  POWERUP_DEFINITIONS,
  DOUBLE_DOWN_MIN_ENEMY_TIER,
} from '../../src/config.ts';

test('tiers are ordered small < medium < large < boss', () => {
  assert.deepEqual(ENEMY_TIERS, ['small', 'medium', 'large', 'boss']);
});

test('isTierAtLeast compares tier order', () => {
  for (const [i, tier] of ENEMY_TIERS.entries()) {
    for (const [j, minTier] of ENEMY_TIERS.entries()) {
      assert.equal(isTierAtLeast(tier, minTier), i >= j, `${tier} vs ${minTier}`);
    }
  }
});

test('double-down minimum tier admits medium and larger only', () => {
  assert.equal(isTierAtLeast('small', DOUBLE_DOWN_MIN_ENEMY_TIER), false);
  assert.equal(isTierAtLeast('medium', DOUBLE_DOWN_MIN_ENEMY_TIER), true);
  assert.equal(isTierAtLeast('boss', DOUBLE_DOWN_MIN_ENEMY_TIER), true);
});

test('Enemy copies every definition property and starts with full hits', () => {
  for (const def of Object.values<EnemyDefinition>(ENEMY_DEFINITIONS)) {
    const enemy = new Enemy(def);
    for (const key of Object.keys(def) as (keyof EnemyDefinition)[]) {
      assert.equal(enemy[key], def[key], `${def.id}.${key}`);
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
  for (const def of Object.values<WeaponDefinition>(WEAPON_DEFINITIONS)) {
    const weapon = new Weapon(def);
    for (const key of Object.keys(def) as (keyof WeaponDefinition)[]) {
      assert.equal(weapon[key], def[key], `${def.id}.${key}`);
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
  for (const def of Object.values<ArmorDefinition>(ARMOR_DEFINITIONS)) {
    const armor = new Armor(def);
    for (const key of Object.keys(def) as (keyof ArmorDefinition)[]) {
      assert.equal(armor[key], def[key], `${def.id}.${key}`);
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
