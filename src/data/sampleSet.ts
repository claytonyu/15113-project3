/**
 * The bundled sample question set (LEARNING.md > Question Storage Format).
 * PLACEHOLDER: the real content is not decided. World capitals are used
 * because the answers are short and all of the same kind, which keeps
 * distractors plausible and will work for typed answers later.
 */
import type { QuestionSet } from '../model/question.ts';

export const SAMPLE_SET: QuestionSet = {
  id: 'sample-capitals',
  name: 'Sample: World Capitals (placeholder)',
  questions: [
    { id: 'cap-france', prompt: 'What is the capital of France?', answers: ['Paris'] },
    { id: 'cap-japan', prompt: 'What is the capital of Japan?', answers: ['Tokyo'] },
    { id: 'cap-canada', prompt: 'What is the capital of Canada?', answers: ['Ottawa'] },
    { id: 'cap-australia', prompt: 'What is the capital of Australia?', answers: ['Canberra'] },
    { id: 'cap-brazil', prompt: 'What is the capital of Brazil?', answers: ['Brasília', 'Brasilia'] },
    { id: 'cap-egypt', prompt: 'What is the capital of Egypt?', answers: ['Cairo'] },
    { id: 'cap-kenya', prompt: 'What is the capital of Kenya?', answers: ['Nairobi'] },
    { id: 'cap-usa', prompt: 'What is the capital of the United States?', answers: ['Washington, D.C.', 'Washington DC'] },
  ],
};
