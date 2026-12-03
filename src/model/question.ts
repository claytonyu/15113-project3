/**
 * Question and question set shapes (LEARNING.md > Question Storage Format).
 */

export interface Question {
  /** Imported recall cards declare their type. Bundled cards default to recall. */
  type?: 'recall';
  /** Unique ID. Logs, statistics, and scheduling refer to questions by this, never by prompt text. */
  id: string;
  prompt: string;
  /** Accepted answers. The first is the canonical one shown on the reveal screen. */
  answers: [string, ...string[]];
}

export interface QuestionSet {
  id: string;
  name: string;
  questions: Question[];
}
