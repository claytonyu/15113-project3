/**
 * Random helpers. Every function takes an `rng` returning a number in [0, 1),
 * so tests can pass a fixed sequence. The real game passes Math.random.
 */

/** Returns a shuffled copy of `items` (Fisher-Yates). The input is not changed. */
export function shuffle(items, rng = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
