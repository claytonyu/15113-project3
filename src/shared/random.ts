/**
 * Random helpers. Every function takes an `rng` returning a number in [0, 1),
 * so tests can pass a fixed sequence. The real game passes Math.random.
 */

/** A source of random numbers in [0, 1), like Math.random. */
export type Rng = () => number;

/** Returns a shuffled copy of `items` (Fisher-Yates). The input is not changed. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    // Both indexes are in range, so the non-null assertions are safe.
    const temp = result[i]!;
    result[i] = result[j]!;
    result[j] = temp;
  }
  return result;
}
