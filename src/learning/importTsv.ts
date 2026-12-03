/** Reads the headerless TSV format used by the flashcard import page. */
import type { Question, QuestionSet } from '../model/question.ts';

/** Parses a whole deck or reports the first invalid row with its file line number. */
export function parseQuestionSetTsv(text: string, name: string, id: string): QuestionSet {
  const setName = name.trim();
  if (!setName) throw new Error('Enter a name for this question set.');

  const questions: Question[] = [];
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  for (const [index, line] of lines.entries()) {
    if (!line.trim() && !line.includes('\t')) continue;
    const [type, prompt, answer, ...alternates] = line.split('\t').map((field) => field.trim());
    const location = `Line ${index + 1}`;
    if (type !== 'recall') {
      throw new Error(`${location}: Unsupported question type “${type}”. Use recall.`);
    }
    if (!prompt || !answer) {
      throw new Error(`${location}: Enter a question and a canonical answer.`);
    }
    // Spreadsheet exports can pad shorter rows to match the deck's widest row.
    while (alternates.at(-1) === '') alternates.pop();
    if (alternates.includes('')) {
      throw new Error(`${location}: Remove blank cells between alternate answers.`);
    }
    questions.push({ id: String(questions.length + 1), type, prompt, answers: [answer, ...alternates] });
  }

  if (questions.length === 0) throw new Error('Add at least one flashcard row.');
  return { id, name: setName, questions };
}
