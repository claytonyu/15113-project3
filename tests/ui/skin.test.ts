/** Regression checks for the skin used by the main game. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ENEMY_DEFINITIONS, POWERUP_DEFINITIONS, STREAK_SHIELD_THRESHOLD } from '../../src/config.ts';
import { ENEMY_LEGEND } from '../../src/data/floors.ts';
import { Run } from '../../src/gameplay/run.ts';
import { parseFloor, tileAt } from '../../src/model/floor.ts';
import { Powerup } from '../../src/model/gameObjects.ts';
import { enemyArt, sound } from '../../src/ui/skin/assets.ts';
import { challengeCue } from '../../src/ui/skin/cues.ts';
import { combatImpacts, healthPopup, lunge } from '../../src/ui/skin/impacts.ts';
import { terrainAppearance } from '../../src/ui/skin/terrain.ts';

const room = {
  id: 'skin-test',
  map: ['#######', '#@m...#', '#....>#', '#######'],
};

test('decorative masonry closes all four corners without replacing logical void tiles', () => {
  const floor = parseFloor({ ...room, map: [' ##### ', '#@m...#', '#....>#', ' ##### '] }, ENEMY_LEGEND);
  for (const [x, y, round] of [[0, 0, 'nw'], [6, 0, 'ne'], [0, 3, 'sw'], [6, 3, 'se']] as const) {
    const position = { x, y };
    assert.equal(tileAt(floor, position), 'void');
    assert.equal(terrainAppearance(floor, position)?.masonry?.round, round);
  }
  assert.deepEqual(terrainAppearance(floor, { x: 1, y: 0 })?.masonry?.exposed, ['north', 'south']);
});

test('masonry does not draw a seam across a connected corridor junction, in either direction', () => {
  const map = ['             ', ' #####       ', '#@m...#####  ', '#..........# ', '#.....#...># ', ' ##### ###   '];
  const check = (rows: string[], x: number, side: 'east' | 'west') => {
    const floor = parseFloor({ ...room, map: rows }, ENEMY_LEGEND);
    const boundary = terrainAppearance(floor, { x, y: 2 });
    assert.equal(boundary?.art, 'wallFace');
    assert.equal(boundary?.masonry?.exposed.includes(side), false);
  };
  check(map, 6, 'east');
  check(map.map((row) => [...row].reverse().join('')), 6, 'west');
});

test('enemy and review sprites resolve to distinct local pixel art', () => {
  const sprites = Object.values(ENEMY_DEFINITIONS).map(({ sprite }) => {
    assert.ok(Object.hasOwn(enemyArt, sprite), `missing artwork for ${sprite}`);
    return enemyArt[sprite as keyof typeof enemyArt];
  });
  sprites.push(enemyArt.wisp);
  assert.equal(new Set(sprites).size, sprites.length);
  for (const sprite of sprites) {
    const png = readFileSync(new URL(sprite));
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), 16);
    assert.equal(png.readUInt32BE(20), 16);
  }
});

test('an enemy still attempts the attack when blocked and shows capped damage on a lethal hit', () => {
  const run = new Run({ floors: [room], rng: () => 0.45 });
  run.player.streak = STREAK_SHIELD_THRESHOLD;
  assert.equal(run.move('right').type, 'enemy');
  const guarded = run.answer(false);
  assert.equal(guarded.kind, 'fight');
  assert.deepEqual(combatImpacts(guarded.combat, run.player.hp), [
    { popup: { text: 'Blocked', tone: 'neutral' }, sound: 'guard', damage: 0 },
  ]);

  run.player.loseHp(run.player.hp - 0.5);
  const lethal = run.answer(false);
  assert.equal(lethal.kind, 'fight');
  assert.equal(run.player.hp, 0);
  assert.deepEqual(combatImpacts(lethal.combat, 0.5), [
    { popup: { text: '−0.5', tone: 'damage' }, sound: 'hurt', damage: 0.5 },
  ]);
});

test('double-down yields one lunge cue per roll and caps overkill at the remaining hits', () => {
  const draws = [0, 0.5, 0];
  const run = new Run({ floors: [room], rng: () => draws.shift() ?? 0.5 });
  run.player.inventory.push(new Powerup(POWERUP_DEFINITIONS.double_down));
  assert.equal(run.toggleDoubleDown(), true);
  const moved = run.move('right');
  assert.equal(moved.type, 'enemy');
  moved.enemy.enemy.hitsRemaining = 1;
  const outcome = run.answer(true);
  assert.equal(outcome.kind, 'fight');
  assert.equal(outcome.combat.enemyDefeated, true);
  assert.deepEqual(combatImpacts(outcome.combat, run.player.hp), [
    { popup: { text: 'MISS', tone: 'miss' }, sound: 'miss', damage: 0 },
    { popup: { text: '−1', tone: 'critical', caption: 'DOUBLE HIT' }, sound: 'doubleHit', damage: 1 },
  ]);
  assert.equal(run.floor.requiredEnemyTotal, 1);
  assert.equal(run.floor.enemies.length, 0);
});

test('a potion popup shows actual health restored, including a half point', () => {
  const run = new Run({ floors: [room] });
  run.player.loseHp(0.5);
  run.player.inventory.push(new Powerup(POWERUP_DEFINITIONS.healing_potion));
  const restored = run.useHealingPotion();
  assert.ok(restored !== null);
  assert.deepEqual(healthPopup(restored), { text: '+0.5', tone: 'heal' });
  assert.equal(healthPopup(0), undefined);
});

test('the three challenge starts sound distinct and have local clips', () => {
  const keys = [challengeCue('fight'), challengeCue('door'), challengeCue('chest')];
  assert.equal(new Set(keys).size, 3);
  assert.equal(challengeCue('exit'), undefined);
  for (const key of [...keys, 'stepA', 'stepB'] as const) {
    assert.ok(key);
    assert.ok(readFileSync(new URL(sound[key])).length > 0);
  }
});

test('a lunge calls the impact at contact, or immediately with reduced motion', async (context) => {
  const original = globalThis.matchMedia;
  context.after(() => {
    if (original) globalThis.matchMedia = original;
    else Reflect.deleteProperty(globalThis, 'matchMedia');
  });
  let reduced = false;
  globalThis.matchMedia = () => ({ matches: reduced }) as MediaQueryList;

  /** Holds an animation phase until the test advances it. */
  function phase() {
    let finish!: () => void;
    const promise = new Promise<void>((resolve) => { finish = resolve; });
    return { promise, finish };
  }
  const arrival = phase();
  const returnHome = phase();
  const stages: string[] = [];
  const actor = {
    classList: { add() {}, remove() {} },
    animate() {
      const first = stages.length === 0;
      stages.push(first ? 'approach' : 'return');
      return { finished: (first ? arrival : returnHome).promise, cancel() {} };
    },
  } as unknown as HTMLElement;
  const attack = lunge(actor, 64, 0, () => stages.push('impact'));
  assert.deepEqual(stages, ['approach']);
  arrival.finish();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(stages, ['approach', 'impact', 'return']);
  returnHome.finish();
  await attack;

  reduced = true;
  stages.length = 0;
  await lunge(actor, 64, 0, () => stages.push('impact'));
  assert.deepEqual(stages, ['impact']);
});
