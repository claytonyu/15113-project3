/** Tracks mastery of the cards missed in a lost dungeon run. */
import { REVIEW_CORRECT_NEEDED } from '../config.ts';
import type { Question } from '../model/question.ts';
import { QuizSession, type QuizSessionOptions } from './quizSession.ts';

export class ReviewRun {
  readonly session: QuizSession;
  private readonly correctByQuestion = new Map<string, number>();

  /** Snapshots the missed cards and shares progress with the original quiz. */
  constructor(original: QuizSession, options: QuizSessionOptions = {}) {
    this.session = new QuizSession([...original.questionSets], { ...options, statsBySet: original.statsBySet });
    for (const id of original.missedQuestionIds) this.correctByQuestion.set(id, 0);
  }

  /** Returns the eligible cards, including those answered wrong during review. */
  get remainingQuestions(): Question[] {
    return this.session.questions.filter((question) => {
      const correct = this.correctByQuestion.get(question.id);
      return correct !== undefined && correct < REVIEW_CORRECT_NEEDED;
    });
  }

  get complete(): boolean {
    return this.remainingQuestions.length === 0;
  }

  /** Credits a correct answer toward the threshold for a missed card. */
  answer(questionId: string, correct: boolean): void {
    const count = this.correctByQuestion.get(questionId);
    if (correct && count !== undefined && count < REVIEW_CORRECT_NEEDED) {
      this.correctByQuestion.set(questionId, count + 1);
    }
  }
}
