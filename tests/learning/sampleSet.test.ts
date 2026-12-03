import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MC_OPTION_COUNT } from '../../src/config.ts';
import { SAMPLE_SET } from '../../src/data/sampleSet.ts';
import { normalizeAnswer } from '../../src/learning/multipleChoice.ts';

test('sample set has an id, a name and questions', () => {
  assert.equal(typeof SAMPLE_SET.id, 'string');
  assert.ok(SAMPLE_SET.id.length > 0);
  assert.equal(typeof SAMPLE_SET.name, 'string');
  assert.ok(Array.isArray(SAMPLE_SET.questions));
  assert.ok(SAMPLE_SET.questions.length > 0);
});

test('every question follows the storage format', () => {
  for (const question of SAMPLE_SET.questions) {
    assert.equal(typeof question.id, 'string');
    assert.ok(question.id.length > 0);
    assert.equal(typeof question.prompt, 'string');
    assert.ok(question.prompt.length > 0);
    assert.ok(Array.isArray(question.answers) && question.answers.length > 0, question.id);
    assert.ok(question.answers.every((a) => typeof a === 'string' && a.trim().length > 0));
  }
});

test('question ids are unique', () => {
  const ids = SAMPLE_SET.questions.map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('set has at least MC_OPTION_COUNT distinct canonical answers', () => {
  const keys = new Set(SAMPLE_SET.questions.map((q) => normalizeAnswer(q.answers[0])));
  assert.ok(keys.size >= MC_OPTION_COUNT, `${keys.size} distinct answers`);
});
