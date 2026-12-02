/**
 * A multiple choice quiz over one question set, with no game around it (step 1).
 * Answering is two-phase: `choose` grades and returns a pending result for the
 * reveal screen, and only `confirm` (the "Continue" button) applies it.
 * Questions are asked in set order and loop; scheduling arrives in step 2.
 */
import type { Question, QuestionSet } from '../model/question.ts';
import { buildOptions, isCorrectChoice, type McOption } from './multipleChoice.ts';
import type { Rng } from './random.ts';

/** A graded answer, shown on the reveal screen before it is confirmed. */
export interface AnswerResult {
  questionId: string;
  choice: string;
  correct: boolean;
  correctAnswer: string;
}

export class QuizSession {
  readonly questionSet: QuestionSet;
  private readonly rng: Rng;
  private questionIndex = 0;
  pendingResult: AnswerResult | null = null;
  answeredCount = 0;
  correctCount = 0;
  options: McOption[];

  constructor(questionSet: QuestionSet, rng: Rng = Math.random) {
    this.questionSet = questionSet;
    this.rng = rng;
    this.options = this.buildCurrentOptions();
  }

  /** The question currently on screen. */
  get currentQuestion(): Question {
    // questionIndex always wraps within the set, so the entry exists.
    return this.questionSet.questions[this.questionIndex]!;
  }

  /** Grades the player's choice and holds the result until `confirm`. */
  choose(choice: string): AnswerResult {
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
  confirm(): void {
    if (!this.pendingResult) {
      throw new Error('Nothing to confirm; call choose() first.');
    }
    this.answeredCount += 1;
    if (this.pendingResult.correct) {
      this.correctCount += 1;
    }
    this.pendingResult = null;
    this.questionIndex = (this.questionIndex + 1) % this.questionSet.questions.length;
    this.options = this.buildCurrentOptions();
  }

  private buildCurrentOptions(): McOption[] {
    return buildOptions(this.currentQuestion, this.questionSet, this.rng);
  }
}
