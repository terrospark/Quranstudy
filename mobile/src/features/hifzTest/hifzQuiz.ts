import type { RecitePassage } from '../recite/useRecitePassage';
import { testWords, type TestWord } from './hifzTest';

/** A random number in [0, 1). */
export type Rand = () => number;

/** Deterministic generator (mulberry32), so a quiz can be rebuilt from its seed. */
export function seededRandom(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Texts are the API's own strings, never edited. */
export interface NextAyahQuestion {
  kind: 'nextAyah';
  prompt: { verseKey: string; text: string };
  options: { verseKey: string; text: string }[];
  answer: number;
}

export interface FillBlankQuestion {
  kind: 'fillBlank';
  verseKey: string;
  words: TestWord[];
  blank: number;
  options: string[];
  answer: number;
}

export type HifzQuestion = NextAyahQuestion | FillBlankQuestion;

const OTHERS = 3;

function shuffled<T>(items: readonly T[], rand: Rand): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Up to `n` items of `pool`, in random order, each with a text no earlier pick (or `taken`) has. */
function pickDistinct<T>(pool: readonly T[], text: (item: T) => string, taken: string[], n: number, rand: Rand): T[] {
  const seen = new Set(taken);
  const picked: T[] = [];
  for (const item of shuffled(pool, rand)) {
    if (picked.length === n) break;
    const t = text(item);
    if (seen.has(t)) continue;
    seen.add(t);
    picked.push(item);
  }
  return picked;
}

/** Prompt ayah at `index`; options: the next ayah plus up to 3 others from the passage's surah, shuffled. Null for the last ayah of the surah. */
export function nextAyahQuestion(
  ayat: readonly { verseKey: string; text: string }[],
  index: number,
  rand: Rand,
): NextAyahQuestion | null {
  if (!Number.isInteger(index) || index < 0 || index + 1 >= ayat.length) return null;
  const prompt = ayat[index];
  const next = ayat[index + 1];
  const others = ayat.filter((_, i) => i !== index && i !== index + 1);
  const wrong = pickDistinct(others, (a) => a.text, [next.text], OTHERS, rand);
  if (wrong.length < 1) return null;
  const options = shuffled([next, ...wrong], rand).map((o) => ({ verseKey: o.verseKey, text: o.text }));
  return {
    kind: 'nextAyah',
    prompt: { verseKey: prompt.verseKey, text: prompt.text },
    options,
    answer: options.findIndex((o) => o.verseKey === next.verseKey),
  };
}

/** One word hidden (not the first of the ayah when the ayah has more than one word); 3 distractors from other words of the passage whose text differs from the answer. */
export function fillBlankQuestion(passage: RecitePassage, ayahIndex: number, rand: Rand): FillBlankQuestion | null {
  const ayah = passage.ayat[ayahIndex];
  if (!ayah) return null;
  const words = testWords({ ...passage, ayat: [ayah] });
  if (words.length === 0) return null;
  const blank = words.length > 1 ? 1 + Math.floor(rand() * (words.length - 1)) : 0;
  const answer = words[blank].text;
  const wrong = pickDistinct(testWords(passage), (w) => w.text, [answer], OTHERS, rand);
  if (wrong.length < 1) return null;
  const options = shuffled([answer, ...wrong.map((w) => w.text)], rand);
  return { kind: 'fillBlank', verseKey: ayah.verseKey, words, blank, options, answer: options.indexOf(answer) };
}

/** A next-ayah question for passage ayah `i`, only when the answer (the next ayah) is itself in the passage. */
function nextAyahInPassage(
  passage: RecitePassage,
  surahAyat: readonly { verseKey: string; text: string }[],
  i: number,
  rand: Rand,
): NextAyahQuestion | null {
  const at = surahAyat.findIndex((a) => a.verseKey === passage.ayat[i].verseKey);
  const next = surahAyat[at + 1];
  if (at < 0 || !next || !passage.ayat.some((a) => a.verseKey === next.verseKey)) return null;
  return nextAyahQuestion(surahAyat, at, rand);
}

/** Questions for ayat in passage order, cycling from a seeded start; ayat that cannot make a question (for next-ayah, one whose next ayah is outside the passage) are skipped, so there may be fewer than `count`. */
export function buildQuiz(
  kind: 'nextAyah' | 'fillBlank',
  passage: RecitePassage,
  surahAyat: readonly { verseKey: string; text: string }[],
  count: number,
  rand: Rand,
): HifzQuestion[] {
  const n = passage.ayat.length;
  if (n === 0 || !(count > 0)) return [];
  const start = Math.floor(rand() * n);
  const quiz: HifzQuestion[] = [];
  for (let step = 0; step < n && quiz.length < count; step++) {
    const i = (start + step) % n;
    const q = kind === 'fillBlank' ? fillBlankQuestion(passage, i, rand) : nextAyahInPassage(passage, surahAyat, i, rand);
    if (q) quiz.push(q);
  }
  return quiz;
}
