import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOUBLE_DOWN_KEY } from '../../src/config.ts';
import { keyToDirection, tapToDirection } from '../../src/gameplay/input.ts';

test('WASD and arrow keys map to directions', () => {
  assert.equal(keyToDirection('w'), 'up');
  assert.equal(keyToDirection('a'), 'left');
  assert.equal(keyToDirection('s'), 'down');
  assert.equal(keyToDirection('d'), 'right');
  assert.equal(keyToDirection('ArrowUp'), 'up');
  assert.equal(keyToDirection('ArrowLeft'), 'left');
  assert.equal(keyToDirection('ArrowDown'), 'down');
  assert.equal(keyToDirection('ArrowRight'), 'right');
});

test('letter keys work with Shift or Caps Lock', () => {
  assert.equal(keyToDirection('W'), 'up');
  assert.equal(keyToDirection('D'), 'right');
});

test('the double-down key and other keys are not movement', () => {
  assert.equal(keyToDirection(DOUBLE_DOWN_KEY), null);
  assert.equal(keyToDirection(DOUBLE_DOWN_KEY.toUpperCase()), null);
  for (const key of ['Enter', ' ', 'x', 'Escape', '']) {
    assert.equal(keyToDirection(key), null, key);
  }
});

test('a tap steps along the axis with the larger distance', () => {
  const player = { x: 5, y: 5 };
  assert.equal(tapToDirection(player, { x: 9, y: 6 }), 'right');
  assert.equal(tapToDirection(player, { x: 1, y: 3 }), 'left');
  assert.equal(tapToDirection(player, { x: 6, y: 9 }), 'down');
  assert.equal(tapToDirection(player, { x: 4, y: 0 }), 'up');
  assert.equal(tapToDirection(player, { x: 5, y: 6 }), 'down');
});

test('a tap at equal distances moves horizontally', () => {
  assert.equal(tapToDirection({ x: 5, y: 5 }, { x: 7, y: 7 }), 'right');
  assert.equal(tapToDirection({ x: 5, y: 5 }, { x: 3, y: 7 }), 'left');
});

test("tapping the player's own tile does nothing", () => {
  assert.equal(tapToDirection({ x: 2, y: 3 }, { x: 2, y: 3 }), null);
});
