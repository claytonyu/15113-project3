import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MC_OPTION_COUNT } from '../src/config.js';
import { QuizSession } from '../src/logic/quizSession.js';
import { SAMPLE_SET } from '../src/data/sampleSet.js';

const rng = () => 0;

function wrongOption(session) {
  const correct = session.currentQuestion.answers[0];
  return session.options.find((o) => o !== null && o !== correct);
}

test('starts at the first question with options built for it', () => {
  const session = new QuizSession(SAMPLE_SET, rng);
  assert.equal(session.currentQuestion.id, SAMPLE_SET.questions[0].id);
  assert.equal(session.options.length, MC_OPTION_COUNT);
  assert.ok(session.options.includes(SAMPLE_SET.questions[0].answers[0]));
  assert.equal(session.answeredCount, 0);
  assert.equal(session.correctCount, 0);
});

test('choose returns the reveal result without changing counts', () => {
  const session = new QuizSession(SAMPLE_SET, rng);
  const question = session.currentQuestion;
  const result = session.choose(question.answers[0]);
  assert.deepEqual(result, {
    questionId: question.id,
    choice: question.answers[0],
    correct: true,
    correctAnswer: question.answers[0],
  });
  assert.equal(session.answeredCount, 0);
  assert.equal(session.correctCount, 0);
  assert.equal(session.currentQuestion.id, question.id, 'question does not advance before confirm');
});

test('wrong choice is graded wrong and reveals the canonical answer', () => {
  const session = new QuizSession(SAMPLE_SET, rng);
  const choice = wrongOption(session);
  const result = session.choose(choice);
  assert.equal(result.correct, false);
  assert.equal(result.correctAnswer, session.currentQuestion.answers[0]);
});

test('confirm applies the pending result and advances', () => {
  const session = new QuizSession(SAMPLE_SET, rng);
  session.choose(session.currentQuestion.answers[0]);
  session.confirm();
  assert.equal(session.answeredCount, 1);
  assert.equal(session.correctCount, 1);
  assert.equal(session.currentQuestion.id, SAMPLE_SET.questions[1].id);
  assert.ok(session.options.includes(SAMPLE_SET.questions[1].answers[0]));

  session.choose(wrongOption(session));
  session.confirm();
  assert.equal(session.answeredCount, 2);
  assert.equal(session.correctCount, 1);
});

test('choosing twice without confirm throws and keeps the first result', () => {
  const session = new QuizSession(SAMPLE_SET, rng);
  const first = session.choose(wrongOption(session));
  assert.throws(() => session.choose(session.currentQuestion.answers[0]));
  session.confirm();
  assert.equal(first.correct, false);
  assert.equal(session.correctCount, 0);
  assert.equal(session.answeredCount, 1);
});

test('confirm without choose throws and changes nothing', () => {
  const session = new QuizSession(SAMPLE_SET, rng);
  assert.throws(() => session.confirm());
  assert.equal(session.answeredCount, 0);
  assert.equal(session.currentQuestion.id, SAMPLE_SET.questions[0].id);
  session.choose(session.currentQuestion.answers[0]);
  session.confirm();
  assert.throws(() => session.confirm(), 'cannot confirm the same answer twice');
  assert.equal(session.answeredCount, 1);
});

test('questions loop back to the start after the last one', () => {
  const session = new QuizSession(SAMPLE_SET, rng);
  const n = SAMPLE_SET.questions.length;
  const seen = [];
  for (let i = 0; i < n + 2; i++) {
    seen.push(session.currentQuestion.id);
    session.choose(session.currentQuestion.answers[0]);
    session.confirm();
  }
  const ids = SAMPLE_SET.questions.map((x) => x.id);
  assert.deepEqual(seen, [...ids, ids[0], ids[1]]);
  assert.equal(session.answeredCount, n + 2);
  assert.equal(session.correctCount, n + 2);
});

test('a one-question set loops onto itself', () => {
  const set = { id: 's', name: 'S', questions: [{ id: 'only', prompt: 'P', answers: ['A'] }] };
  const session = new QuizSession(set, rng);
  session.choose('A');
  session.confirm();
  assert.equal(session.currentQuestion.id, 'only');
  assert.deepEqual(session.options, ['A', ...Array(MC_OPTION_COUNT - 1).fill(null)]);
});
