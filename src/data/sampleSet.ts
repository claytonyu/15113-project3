/** Loads bundled TSV examples into question sets. */
import { parseQuestionSetTsv } from '../learning/importTsv.ts';
import type { QuestionSet } from '../model/question.ts';

const SAMPLE_SET_ID = 'sample-capitals';
const SAMPLE_SET_NAME = 'Sample: World Capitals (placeholder)';

/** Keeps Node's direct TypeScript tests independent from Vite's raw-asset loader. */
// This is ONLY used for testing
const nodeQuestionExampleTsv = `recall\tWhat is the capital of France?\tParis
recall\tWhat is the capital of Japan?\tTokyo
recall\tWhat is the capital of Canada?\tOttawa
recall\tWhat is the capital of Australia?\tCanberra
recall\tWhat is the capital of Brazil?\tBrasília\tBrasilia
recall\tWhat is the capital of Egypt?\tCairo
recall\tWhat is the capital of Kenya?\tNairobi
recall\tWhat is the capital of the United States?\tWashington, D.C.\tWashington DC
`;

/** The legacy one-set default used by isolated game and Node test code. */
export const SAMPLE_SET: QuestionSet = parseQuestionSetTsv(
  nodeQuestionExampleTsv,
  SAMPLE_SET_NAME,
  SAMPLE_SET_ID,
);

interface BundledQuestionSetSource {
  id: string;
  name: string;
  loadUrl: () => Promise<string>;
}

/** Lists each example deck and defers its asset request until first-run setup. */
const BUNDLED_QUESTION_SET_SOURCES: BundledQuestionSetSource[] = [
  { id: 'chess-basics', name: 'Chess Basics', loadUrl: async () => (await import('./question-examples/chess-basics.tsv?url')).default },
  { id: SAMPLE_SET_ID, name: 'World Capitals', loadUrl: async () => (await import('./question-examples/country-capitals.tsv?url')).default },
  { id: 'geometry-basics', name: 'Geometry Basics', loadUrl: async () => (await import('./question-examples/geometry-basics.tsv?url')).default },
  { id: 'music-basics', name: 'Music Basics', loadUrl: async () => (await import('./question-examples/music-basics.tsv?url')).default },
  { id: 'solar-system', name: 'Solar System', loadUrl: async () => (await import('./question-examples/solar-system.tsv?url')).default },
];

export const BUNDLED_QUESTION_SET_IDS = new Set(BUNDLED_QUESTION_SET_SOURCES.map(({ id }) => id));

/** Fetches and parses every small TSV asset for a new question library. */
export async function loadBundledQuestionSets(): Promise<QuestionSet[]> {
  return Promise.all(BUNDLED_QUESTION_SET_SOURCES.map(async ({ id, name, loadUrl }) => {
    const response = await fetch(await loadUrl());
    if (!response.ok) throw new Error(`Could not load the ${name} example deck.`);
    return parseQuestionSetTsv(await response.text(), name, id);
  }));
}
