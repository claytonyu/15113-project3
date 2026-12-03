/** Ordered answer formats and the card's progress through them. */
import { CORRECT_TO_ADVANCE } from '../config.ts';

/** The position sets the order. It carries no information about the difficulty gap. */
export const ANSWER_FORMAT_ORDER = ['mc', 'typed'] as const;

export type AnswerFormat = typeof ANSWER_FORMAT_ORDER[number];
export type FormatCounts = [shown: number, wrong: number];

export interface FormatProgress<F extends string = AnswerFormat> {
  format: F;
  promotionStreak: number;
  counts: Partial<Record<F, FormatCounts>>;
}

/** Starts at the easiest format available for the card. */
export function createFormatProgress<F extends string>(order: readonly F[]): FormatProgress<F> {
  const format = order[0];
  if (format === undefined) throw new Error('A card needs at least one available answer format.');
  return { format, promotionStreak: 0, counts: {} };
}

/** Credits the actual prompt format and moves at most one step through the available formats. */
export function recordFormatAnswer<F extends string>(
  progress: FormatProgress<F>,
  askedFormat: F,
  correct: boolean,
  order: readonly F[],
  threshold = CORRECT_TO_ADVANCE,
): FormatProgress<F> {
  const position = order.indexOf(askedFormat);
  if (position === -1) throw new Error(`Unsupported answer format: ${askedFormat}`);
  const [shown, wrong] = progress.counts[askedFormat] ?? [0, 0];
  const streak = correct ? (progress.format === askedFormat ? progress.promotionStreak : 0) + 1 : 0;
  const next = correct ? (streak >= threshold ? position + 1 : position) : position - 1;
  const format = order[next] ?? askedFormat;
  return {
    format,
    promotionStreak: format === askedFormat ? streak : 0,
    counts: { ...progress.counts, [askedFormat]: [shown + 1, wrong + Number(!correct)] },
  };
}
