import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MC_OPTION_COUNT } from '../../src/config.ts';
import { normalizeAnswer, buildOptions, isCorrectChoice } from '../../src/learning/multipleChoice.ts';
import type { McOption } from '../../src/learning/multipleChoice.ts';
import type { Rng } from '../../src/shared/random.ts';
import type { Question, QuestionSet } from '../../src/model/question.ts';
import { SAMPLE_SET } from '../../src/data/sampleSet.ts';

const FIXED_RNGS: Rng[] = [() => 0, () => 0.5, () => 0.999];

function makeSet(questions: Question[]): QuestionSet {
  return { id: 'test-set', name: 'Test set', questions };
}

function q(id: string, ...answers: [string, ...string[]]): Question {
  return { id, prompt: `Prompt ${id}`, answers };
}

function nonNull(options: McOption[]): string[] {
  return options.filter((o): o is string => o !== null);
}

test('normalizeAnswer lowercases, trims and collapses whitespace', () => {
  assert.equal(normalizeAnswer('  New   York '), 'new york');
  assert.equal(normalizeAnswer('PARIS'), 'paris');
  assert.equal(normalizeAnswer('a\t\nb'), 'a b');
});

test('options always have MC_OPTION_COUNT entries for every sample question', () => {
  for (const rng of FIXED_RNGS) {
    for (const question of SAMPLE_SET.questions) {
      const options = buildOptions(question, SAMPLE_SET, rng);
      assert.equal(options.length, MC_OPTION_COUNT);
      assert.ok(options.every((o) => o !== null), 'sample set is large enough to fill every option');
    }
  }
});

test('correct answer appears exactly once in the options', () => {
  for (const rng of FIXED_RNGS) {
    for (const question of SAMPLE_SET.questions) {
      const options = buildOptions(question, SAMPLE_SET, rng);
      const matches = nonNull(options).filter((o) => isCorrectChoice(question, o));
      assert.equal(matches.length, 1, `question ${question.id}`);
      assert.ok(options.includes(question.answers[0]), 'canonical answer is shown');
    }
  }
});

test('options pad with null when the set is too small', () => {
  const set = makeSet([q('a', 'Alpha'), q('b', 'Beta')]);
  for (const rng of FIXED_RNGS) {
    const options = buildOptions(set.questions[0]!, set, rng);
    assert.equal(options.length, MC_OPTION_COUNT);
    assert.deepEqual([...nonNull(options)].sort(), ['Alpha', 'Beta']);
    assert.equal(options.filter((o) => o === null).length, MC_OPTION_COUNT - 2);
    // nulls only pad the end, so real options are contiguous
    assert.deepEqual(options.slice(2), Array(MC_OPTION_COUNT - 2).fill(null));
  }
});

test('a set with one question yields the answer plus nulls', () => {
  const set = makeSet([q('only', 'Solo')]);
  const options = buildOptions(set.questions[0]!, set, () => 0);
  assert.deepEqual(options, ['Solo', ...Array(MC_OPTION_COUNT - 1).fill(null)]);
});

test('a distractor equal to an alternate accepted answer is never shown', () => {
  const set = makeSet([
    q('brazil', 'Brasília', 'Brasilia'),
    q('dup', '  BRASILIA '),
    q('x', 'Xeno'),
  ]);
  for (const rng of FIXED_RNGS) {
    const options = nonNull(buildOptions(set.questions[0]!, set, rng));
    assert.deepEqual([...options].sort(), ['Brasília', 'Xeno']);
  }
});

test('two other answers differing only by case or spacing appear once', () => {
  const set = makeSet([
    q('main', 'Main'),
    q('ny1', 'New York'),
    q('ny2', '  new   YORK '),
    q('z', 'Zed'),
  ]);
  for (const rng of FIXED_RNGS) {
    const options = nonNull(buildOptions(set.questions[0]!, set, rng));
    const keys = options.map(normalizeAnswer);
    assert.equal(new Set(keys).size, keys.length, 'no duplicate options');
    assert.equal(keys.filter((k) => k === 'new york').length, 1);
    assert.equal(options.length, 3);
  }
});

test('distractors come from other questions and are distinct after normalization', () => {
  for (const rng of FIXED_RNGS) {
    for (const question of SAMPLE_SET.questions) {
      const allOptions = buildOptions(question, SAMPLE_SET, rng);
      const options = nonNull(allOptions);
      assert.equal(options.length, allOptions.length, 'every option is filled');
      const keys = options.map(normalizeAnswer);
      assert.equal(new Set(keys).size, keys.length);
      const otherCanonical = new Set(
        SAMPLE_SET.questions.filter((o) => o !== question).map((o) => o.answers[0]),
      );
      for (const option of options) {
        if (option !== question.answers[0]) {
          assert.ok(otherCanonical.has(option), `${option} is another question's answer`);
        }
      }
    }
  }
});

test('optionCount parameter controls the number of options', () => {
  const question = SAMPLE_SET.questions[0];
  assert.ok(question, 'sample set has a first question');
  const options = buildOptions(question, SAMPLE_SET, () => 0, 3);
  assert.equal(options.length, 3);
});

test('buildOptions is deterministic for a fixed rng', () => {
  const question = SAMPLE_SET.questions[2];
  assert.ok(question, 'sample set has a third question');
  assert.deepEqual(
    buildOptions(question, SAMPLE_SET, () => 0.42),
    buildOptions(question, SAMPLE_SET, () => 0.42),
  );
});

test('isCorrectChoice accepts any accepted answer after normalization', () => {
  const question = q('usa', 'Washington, D.C.', 'Washington DC');
  assert.equal(isCorrectChoice(question, 'Washington, D.C.'), true);
  assert.equal(isCorrectChoice(question, 'washington dc'), true);
  assert.equal(isCorrectChoice(question, '  WASHINGTON   DC '), true);
  assert.equal(isCorrectChoice(question, 'Washington'), false);
  assert.equal(isCorrectChoice(question, 'Paris'), false);
});
