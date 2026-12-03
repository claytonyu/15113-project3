import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORRECT_TO_ADVANCE, MC_OPTION_COUNT } from '../../src/config.ts';
import { QuizSession, type AskedQuestion } from '../../src/learning/quizSession.ts';
import type { Rng } from '../../src/shared/random.ts';
import { createSetStats, recordEncounter } from '../../src/learning/stats.ts';
import type { QuestionSet } from '../../src/model/question.ts';
import { SAMPLE_SET } from '../../src/data/sampleSet.ts';

const ONE_QUESTION: QuestionSet = {
  id: 'one',
  name: 'One',
  questions: [{ id: 'only', prompt: 'Capital of Australia?', answers: ['Canberra'] }],
};

/** A small deterministic rng (LCG) so loops see varied but repeatable values. */
function sequenceRng(seed = 1): Rng {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

/** A fake clock the test moves by hand. */
function fakeClock(): { now: () => number; advance: (ms: number) => void } {
  let time = 1000;
  return { now: () => time, advance: (ms) => { time += ms; } };
}

/** An answer that is right or wrong for the asked question in its format. */
function answerFor(asked: AskedQuestion, correct: boolean): string {
  const canonical = asked.question.answers[0];
  if (correct) {
    return canonical;
  }
  if (asked.format === 'typed') {
    return 'zzzzzzzzzz';
  }
  const wrong = asked.options.find((o): o is string => o !== null && o !== canonical);
  assert.ok(wrong !== undefined, 'question has a wrong option');
  return wrong;
}

/** Asks, answers and confirms one question. */
function answerOne(session: QuizSession, correct: boolean): AskedQuestion {
  const asked = session.next();
  session.submit(answerFor(asked, correct));
  session.confirm();
  return asked;
}

test('an empty set is rejected', () => {
  assert.throws(() => new QuizSession({ id: 'e', name: 'E', questions: [] }));
});

test('a new question is multiple choice with the answer among the options', () => {
  const session = new QuizSession(SAMPLE_SET, { rng: () => 0 });
  assert.equal(session.current, null);
  const asked = session.next();
  assert.equal(session.current, asked);
  assert.equal(asked.format, 'mc');
  assert.equal(asked.options.length, MC_OPTION_COUNT);
  assert.ok(asked.options.includes(asked.question.answers[0]));
});

test('next while a question is open throws', () => {
  const session = new QuizSession(SAMPLE_SET);
  session.next();
  assert.throws(() => session.next());
  session.submit('anything');
  assert.throws(() => session.next(), 'still open until confirmed');
});

test('submit grades without recording, and confirm records and returns the result', () => {
  const clock = fakeClock();
  const session = new QuizSession(SAMPLE_SET, { rng: () => 0, now: clock.now });
  const asked = session.next();
  clock.advance(2500);
  const result = session.submit(asked.question.answers[0]);
  assert.deepEqual(result, {
    questionId: asked.question.id,
    format: 'mc',
    answer: asked.question.answers[0],
    correct: true,
    overridden: false,
    correctAnswer: asked.question.answers[0],
    responseMs: 2500,
  });
  assert.equal(session.stats.encounterCount, 0);
  assert.equal(session.answeredCount, 0);

  clock.advance(9999); // time on the reveal screen is not counted
  const final = session.confirm();
  assert.deepEqual(final, result);
  assert.equal(session.current, null);
  assert.equal(session.pendingResult, null);
  assert.equal(session.answeredCount, 1);
  assert.equal(session.correctCount, 1);
  assert.equal(session.stats.encounterCount, 1);
  assert.deepEqual(session.stats.log, [[asked.question.id, true, 2500]]);
  assert.deepEqual(session.stats.progress[asked.question.id], [1, 0, 1, 1]);
});

test('a wrong multiple choice answer is graded and recorded wrong', () => {
  const session = new QuizSession(SAMPLE_SET, { rng: () => 0 });
  const asked = session.next();
  const result = session.submit(answerFor(asked, false));
  assert.equal(result.correct, false);
  assert.equal(result.correctAnswer, asked.question.answers[0]);
  session.confirm();
  assert.equal(session.correctCount, 0);
  assert.deepEqual(session.stats.progress[asked.question.id], [1, 1, 0, 1]);
});

test('calls out of order throw and change nothing', () => {
  const session = new QuizSession(SAMPLE_SET);
  assert.throws(() => session.submit('x'), 'submit before next');
  assert.throws(() => session.confirm(), 'confirm before next');
  const asked = session.next();
  assert.throws(() => session.confirm(), 'confirm before submit');
  const first = session.submit(answerFor(asked, false));
  assert.throws(() => session.submit(asked.question.answers[0]), 'submit twice');
  session.confirm();
  assert.equal(first.correct, false);
  assert.throws(() => session.confirm(), 'confirm twice');
  assert.equal(session.answeredCount, 1);
  assert.equal(session.stats.log.length, 1);
});

test('a question switches to typed after CORRECT_TO_ADVANCE correct answers and back after a wrong one', () => {
  const session = new QuizSession(ONE_QUESTION);
  for (let i = 0; i < CORRECT_TO_ADVANCE; i++) {
    assert.equal(answerOne(session, true).format, 'mc');
  }
  const typed = session.next();
  assert.equal(typed.format, 'typed');
  assert.deepEqual(typed.options, []);
  session.submit('nope');
  session.confirm();
  assert.equal(session.next().format, 'mc');
});

test('typed answers use fuzzy matching', () => {
  const stats = createSetStats();
  for (let i = 0; i < CORRECT_TO_ADVANCE; i++) {
    recordEncounter(stats, 'only', true, 0);
  }
  const session = new QuizSession(ONE_QUESTION, { stats });
  assert.equal(session.next().format, 'typed');
  // One edit in eight letters, within the default FUZZY_MAX_EDIT_RATIO.
  assert.equal(session.submit('  canbera ').correct, true);
});

test('overrides apply to typed answers, can be undone, and decide what is recorded', () => {
  const stats = createSetStats();
  for (let i = 0; i < CORRECT_TO_ADVANCE; i++) {
    recordEncounter(stats, 'only', true, 0);
  }
  const session = new QuizSession(ONE_QUESTION, { stats });
  session.next();
  assert.equal(session.submit('Sydney').correct, false);

  let result = session.override(true); // "I was right"
  assert.equal(result.correct, true);
  assert.equal(result.overridden, true);
  result = session.override(false); // changed their mind
  assert.equal(result.correct, false);
  assert.equal(result.overridden, false);
  session.override(true);

  const final = session.confirm();
  assert.equal(final.correct, true);
  assert.equal(final.overridden, true);
  assert.equal(stats.log.at(-1)?.[1], true);
  assert.equal(stats.progress.only?.[2], CORRECT_TO_ADVANCE + 1, 'streak kept growing');
});

test('"I was wrong" turns a matched typed answer wrong and drops it to multiple choice', () => {
  const stats = createSetStats();
  for (let i = 0; i < CORRECT_TO_ADVANCE; i++) {
    recordEncounter(stats, 'only', true, 0);
  }
  const session = new QuizSession(ONE_QUESTION, { stats });
  session.next();
  assert.equal(session.submit('Canberra').correct, true);
  session.override(false);
  assert.equal(session.confirm().correct, false);
  assert.equal(session.next().format, 'mc');
});

test('multiple choice answers cannot be overridden', () => {
  const session = new QuizSession(SAMPLE_SET);
  assert.throws(() => session.override(true), 'nothing submitted');
  const asked = session.next();
  session.submit(answerFor(asked, false));
  assert.throws(() => session.override(true));
  assert.equal(session.pendingResult?.correct, false);
});

test('the question just asked is never asked next when the set has others', () => {
  const session = new QuizSession(SAMPLE_SET, { rng: sequenceRng(7) });
  let previous: string | null = null;
  for (let i = 0; i < 200; i++) {
    const asked = answerOne(session, i % 3 !== 0);
    assert.notEqual(asked.question.id, previous, `encounter ${i + 1}`);
    previous = asked.question.id;
  }
});

test('reloading a two-card set excludes the last confirmed card on the first draw', () => {
  const set: QuestionSet = { ...SAMPLE_SET, questions: SAMPLE_SET.questions.slice(0, 2) };
  const first = new QuizSession(set, { rng: () => 0 });
  const asked = answerOne(first, true);
  const resumed = new QuizSession(set, { stats: first.stats, rng: () => 0 });
  assert.notEqual(resumed.next().question.id, asked.question.id);
});

test('ranked review can select a lower-ranked eligible card', () => {
  const session = new QuizSession(SAMPLE_SET, { rng: () => 0.999999 });
  const [first, second] = SAMPLE_SET.questions;
  assert.equal(session.next([first!, second!], true).question.id, second!.id);
});

test('a one-question set repeats its question, with padded options', () => {
  const session = new QuizSession(ONE_QUESTION);
  session.next();
  session.submit('Sydney');
  session.confirm();
  const asked = session.next();
  assert.equal(asked.question.id, 'only');
  assert.deepEqual(asked.options, ['Canberra', ...Array(MC_OPTION_COUNT - 1).fill(null)]);
});

test('every question in the sample set gets asked', () => {
  const session = new QuizSession(SAMPLE_SET, { rng: sequenceRng(3) });
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    seen.add(answerOne(session, true).question.id);
  }
  assert.equal(seen.size, SAMPLE_SET.questions.length);
});

test('passed-in stats are updated in place', () => {
  const stats = createSetStats();
  const session = new QuizSession(SAMPLE_SET, { stats });
  answerOne(session, true);
  answerOne(session, false);
  assert.equal(session.stats, stats);
  assert.equal(stats.encounterCount, 2);
  assert.equal(stats.log.length, 2);
});
