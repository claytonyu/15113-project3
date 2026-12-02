import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shuffle } from '../src/shared/random.ts';

test('shuffle returns a permutation and does not change the input', () => {
  const input = [1, 2, 3, 4, 5];
  const result = shuffle(input, () => 0.5);
  assert.deepEqual(input, [1, 2, 3, 4, 5]);
  assert.deepEqual([...result].sort(), [1, 2, 3, 4, 5]);
});

test('shuffle is deterministic for a fixed rng', () => {
  const rng = () => 0.3;
  assert.deepEqual(shuffle(['a', 'b', 'c', 'd'], rng), shuffle(['a', 'b', 'c', 'd'], rng));
});

test('shuffle with rng near 1 keeps the order (Fisher-Yates swaps each item with itself)', () => {
  assert.deepEqual(shuffle(['a', 'b', 'c'], () => 0.999), ['a', 'b', 'c']);
});

test('shuffle with rng 0 rotates as Fisher-Yates specifies', () => {
  // i=2 swaps with 0 -> c,b,a ; i=1 swaps with 0 -> b,c,a
  assert.deepEqual(shuffle(['a', 'b', 'c'], () => 0), ['b', 'c', 'a']);
});

test('shuffle handles empty and single-item lists', () => {
  assert.deepEqual(shuffle([], () => 0), []);
  assert.deepEqual(shuffle(['x'], () => 0), ['x']);
});
