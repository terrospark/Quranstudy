/**
 * Checks a machine can make on the ladder's Arabic. They do not replace a teacher's reading: they
 * catch a missing vowel mark and a word used before any rung has shown it.
 */
const MARK = /[ً-ْٰ]/;
const LETTER = /[ء-غف-يٱ]/;

/** The Arabic words in a line, with their marks, without punctuation or the gap sign. */
export const arabicWords = (text: string): string[] =>
  text
    .normalize('NFC')
    .replace(/ـ/g, ' ')
    .split(/[^ء-ْٰٱ]+/)
    .filter((t) => LETTER.test(t));

/**
 * Letters of a word that carry no mark though they should. Exempt: alif and alif maqsurah (they
 * carry a long vowel or nothing), waw and ya holding a long vowel, the l of al- before a doubled
 * letter, and a silent alif after tanwin or the plural waw.
 */
export function unmarked(word: string): string[] {
  const chars = [...word.normalize('NFC')];
  const letters = chars.filter((c) => LETTER.test(c));
  // A letter shown on its own, or a joining shape, is not a word.
  if (letters.length < 2) return [];
  // The word "the" named on its own.
  if (letters.join('') === 'ال') return [];
  const bare: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (!LETTER.test(c)) continue;
    if (MARK.test(chars[i + 1] ?? '')) continue;
    if (c === 'ا' || c === 'ى' || c === 'آ' || c === 'ٱ') continue;
    // The vowel before this letter, looking past a shaddah (NFC puts the shaddah after the vowel).
    let k = i - 1;
    if (chars[k] === '\u0651') k--;
    const vowel = chars[k] ?? '';
    if (c === 'و' && vowel === '\u064F') continue;
    if (c === 'ي' && vowel === '\u0650') continue;
    // The l of al- before a sun letter: the next letter is doubled.
    const doubled = chars.slice(i + 2, i + 4).includes('\u0651');
    if (c === 'ل' && doubled && /[اٱ]/.test(chars[i - 1] ?? '')) continue;
    bare.push(c);
  }
  return bare;
}

/** A word reduced to its letters, without marks, al-, a one-letter prefix or a case ending's alif. */
export function skeleton(word: string): string {
  let s = word.normalize('NFC').replace(/[ً-ْٰ]/g, '').replace(/[أإآٱ]/g, 'ا');
  s = s.replace(/^([وفبلك])(?=ال)/, '').replace(/^لل/, 'ال').replace(/^ال/, '');
  return s;
}

const ENDINGS = /(هما|كما|هم|كم|هن|كن|نا|ها|ون|ين|ان|ات|تم|تن|وا|ه|ك|ي|ت|ة|ا|ن)$/;

/**
 * The shapes a known word may be met in: with a one-letter prefix (and, so, in, for, like, the
 * question a-, the future sa-, a doer's letter on an action), or with an ending the grammar adds (a pronoun, the dual, a plural, a verb's person).
 * Loose on purpose: it catches a new word, not a new form of a known one.
 */
export function shapes(word: string): string[] {
  const out = new Set<string>();
  const base = skeleton(word);
  // In front of all of these an action may carry its doer's letter (he, she or you, we, I).
  const fronts = [base, base.replace(/^[وفبلكاس]/, ''), base.replace(/^[وف][بلكس]/, '')];
  for (const s of [...fronts, ...fronts.map((f) => f.replace(/^[يتنا]/, ''))]) {
    out.add(s);
    const once = s.replace(ENDINGS, '');
    out.add(once);
    out.add(once.replace(ENDINGS, ''));
    // A feminine t opens up before an ending: her car, two cars.
    out.add(`${once}ة`);
    out.add(`${once.replace(/ت$/, '')}ة`);
  }
  return [...out].filter((s) => s.length > 0);
}
