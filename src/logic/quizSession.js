/**
 * A multiple choice quiz over one question set, with no game around it (step 1).
 * Answering is two-phase: `choose` grades and returns a pending result for the
 * reveal screen, and only `confirm` (the "Continue" button) applies it.
 * Questions are asked in set order and loop; scheduling arrives in step 2.
 */
import { buildOptions, isCorrectChoice } from './multipleChoice.js';

export class QuizSession {
  constructor(questionSet, rng = Math.random) {
    this.questionSet = questionSet;
    this.rng = rng;
    this.questionIndex = 0;
    this.pendingResult = null;
    this.answeredCount = 0;
    this.correctCount = 0;
    this.options = this.#buildCurrentOptions();
  }

  /** The question currently on screen. */
  get currentQuestion() {
    return this.questionSet.questions[this.questionIndex];
  }

  /**
   * Grades the player's choice and holds the result until `confirm`.
   * Returns { questionId, choice, correct, correctAnswer } for the reveal screen.
   */
  choose(choice) {
    if (this.pendingResult) {
      throw new Error('Already answered; call confirm() first.');
    }
    const question = this.currentQuestion;
    this.pendingResult = {
      questionId: question.id,
      choice,
      correct: isCorrectChoice(question, choice),
      correctAnswer: question.answers[0],
    };
    return this.pendingResult;
  }

  /** Applies the pending result and moves to the next question. */
  confirm() {
    if (!this.pendingResult) {
      throw new Error('Nothing to confirm; call choose() first.');
    }
    this.answeredCount += 1;
    if (this.pendingResult.correct) {
      this.correctCount += 1;
    }
    this.pendingResult = null;
    this.questionIndex = (this.questionIndex + 1) % this.questionSet.questions.length;
    this.options = this.#buildCurrentOptions();
  }

  #buildCurrentOptions() {
    return buildOptions(this.currentQuestion, this.questionSet, this.rng);
  }
}
