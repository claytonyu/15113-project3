import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFormatProgress, recordFormatAnswer } from '../../src/learning/formatProgress.ts';

test('three arbitrarily named formats advance and fall back one level at a time', () => {
  const order = ['z', 'a', 'm'] as const;
  let state = createFormatProgress(order);
  assert.equal(state.format, 'z');

  for (const expected of ['z', 'a', 'a', 'm', 'm', 'm'] as const) {
    state = recordFormatAnswer(state, state.format, true, order, 2);
    assert.equal(state.format, expected);
  }
  assert.deepEqual(state.counts, { z: [2, 0], a: [2, 0], m: [2, 0] });

  state = recordFormatAnswer(state, 'm', false, order, 2);
  assert.equal(state.format, 'a');
  assert.equal(state.promotionStreak, 0);
  state = recordFormatAnswer(state, 'a', false, order, 2);
  assert.equal(state.format, 'z');
  state = recordFormatAnswer(state, 'z', false, order, 2);
  assert.equal(state.format, 'z');
  assert.deepEqual(state.counts, { z: [3, 1], a: [3, 1], m: [3, 1] });
});
