/**
 * Chance that can be repeated: the same seed always gives the same order, so a page does not
 * reshuffle while it is on screen and a test can hold it still.
 */

/** A seed from a text. Texts that differ by one character give seeds that have nothing in common. */
export function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Numbers from 0 up to 1, in an order fixed by the seed (mulberry32). */
export function chance(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A new list in an order fixed by the seed. */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  const next = chance(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(next() * (i + 1));
    [out[i], out[k]] = [out[k], out[i]];
  }
  return out;
}

/** A question with its options in another order. The right one is still the right one. */
export function mixed<T extends { options: readonly unknown[]; answer: number }>(question: T, seed: number): T {
  const order = shuffled(question.options.map((_, i) => i), seed);
  return { ...question, options: order.map((i) => question.options[i]), answer: order.indexOf(question.answer) };
}

/** A seed for one visit to a screen. */
export const newVisit = () => Math.floor(Math.random() * 0x7fffffff);
