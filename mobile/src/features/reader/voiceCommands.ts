// What a spoken English phrase asks the reader or the Listen screen to do.
//
// The phone's recogniser hands back a few guesses at what was said, often with Quran words
// misheard ("juice" for juz, "Sarah" for surah) and numbers as words. So this does not match
// whole sentences: it cleans the words up, drops the polite ones, turns spoken numbers into
// digits, then looks for what is being asked for. Surah names are matched loosely, by sound.
import type { Chapter } from '../../api/types';

export type VoiceCommand =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'nextAyah' }
  | { type: 'previousAyah' }
  | { type: 'repeat'; times: number }
  | { type: 'slower' }
  | { type: 'faster' }
  | { type: 'normalSpeed' }
  | { type: 'jumpChapter'; chapter: number }
  | { type: 'jumpAyah'; chapter: number; verse: number }
  | { type: 'jumpJuz'; juz: number }
  | { type: 'jumpPage'; page: number }
  | { type: 'search'; query: string };

export type VoiceCommandType = VoiceCommand['type'];

type VoiceChapter = Pick<Chapter, 'id' | 'nameSimple' | 'translatedName' | 'versesCount'>;

export interface VoiceContext {
  chapters: readonly VoiceChapter[];
  /** The surah on screen, for "ayah 12" and "next surah". */
  currentChapter: number;
}

const JUZ_COUNT = 30;
const PAGE_COUNT = 604;
/** A plain command ("play", "next ayah") is a few words; a longer sentence is not taken as one. */
const MAX_PLAIN_WORDS = 6;

const AYAH = 'ayah';
const JUZ = 'juz';
const SURAH = 'surah';
const PAGE = 'page';

/** Words the recogniser writes for the four place words. */
const ALIASES: Record<string, string> = {
  ayah: AYAH, aya: AYAH, ayat: AYAH, ayahs: AYAH, ayas: AYAH, aayah: AYAH, ayeh: AYAH, iya: AYAH,
  verse: AYAH, verses: AYAH,
  juz: JUZ, juzz: JUZ, juzu: JUZ, jus: JUZ, juice: JUZ, juices: JUZ, jews: JUZ, joos: JUZ, jooz: JUZ,
  joose: JUZ, para: JUZ, parah: JUZ, sipara: JUZ, part: JUZ,
  surah: SURAH, sura: SURAH, surat: SURAH, soorah: SURAH, sorah: SURAH, surrah: SURAH, sarah: SURAH,
  sora: SURAH, surahs: SURAH, chapter: SURAH,
  page: PAGE, pages: PAGE, pg: PAGE,
};

/** Polite and linking words that never change what is asked. */
const FILLER = new Set([
  'please', 'pls', 'can', 'could', 'would', 'will', 'you', 'i', 'id', 'want', 'wanna', 'like', 'lets',
  'let', 'us', 'me', 'hey', 'ok', 'okay', 'jariya', 'now', 'just', 'the', 'a', 'an', 'to', 'of', 'in',
  'and', 'number', 'go', 'goto', 'jump', 'take', 'open', 'show', 'turn', 'read', 'at', 'for', 'it',
  'this', 'that', 'one', 'thanks', 'thank', 'playback', 'audio', 'recitation', 'reciting', 'times', 'time',
]);

const UNITS: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  once: 1, twice: 2, thrice: 3,
};

function clean(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`ʿʾ]/g, '')
    .replace(/(\d)\s*:\s*(\d)/g, '$1:$2')
    .replace(/[^a-z0-9: ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const isNumberWord = (w: string) => w in UNITS || w in TENS || w === 'hundred';

/** One run of number words as a number: "two hundred and fifty five", "two fifty five", "twelve". */
function runValue(words: readonly string[]): number | null {
  if (words.includes('hundred')) {
    let total = 0;
    let current = 0;
    for (const w of words) {
      if (w === 'hundred') {
        total += (current || 1) * 100;
        current = 0;
      } else current += UNITS[w] ?? TENS[w] ?? 0;
    }
    return total + current;
  }
  // Without "hundred", group into chunks: a tens word takes a following unit ("fifty five").
  const chunks: number[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (w in TENS) {
      const next = words[i + 1];
      const unit = next !== undefined && UNITS[next] !== undefined && UNITS[next]! < 10 ? UNITS[next]! : 0;
      if (unit) i++;
      chunks.push(TENS[w]! + unit);
    } else chunks.push(UNITS[w]!);
  }
  if (chunks.length === 1) return chunks[0]!;
  // "two fifty five" is said for 255, "one twelve" for 112.
  if (chunks.length === 2 && chunks[0]! >= 1 && chunks[0]! <= 9 && chunks[1]! >= 10) return chunks[0]! * 100 + chunks[1]!;
  return Number(chunks.join(''));
}

/** Words to tokens: place words named one way, spoken numbers as digits, filler dropped. */
function tokens(text: string): string[] {
  const raw = text.split(' ').map((w) => ALIASES[w] ?? w);
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i]!;
    const prev = out[out.length - 1];
    // "page to" is what the recogniser writes for "page two".
    if ((w === 'to' || w === 'too') && (prev === AYAH || prev === JUZ || prev === PAGE || prev === SURAH) && raw[i + 1] === undefined) {
      out.push('2');
      continue;
    }
    if (w in ORDINALS) {
      out.push(String(ORDINALS[w]));
      continue;
    }
    const startsRun = isNumberWord(w) || (w === 'a' && raw[i + 1] === 'hundred');
    if (startsRun) {
      const run: string[] = [];
      let k = i;
      while (k < raw.length) {
        const x = raw[k]!;
        if (isNumberWord(x)) run.push(x);
        else if (x === 'a' && raw[k + 1] === 'hundred') {
          /* "a hundred" */
        } else if (x === 'and' && run.includes('hundred') && raw[k + 1] !== undefined && isNumberWord(raw[k + 1]!)) {
          /* "hundred and five" */
        } else break;
        k++;
      }
      // "one" on its own is usually "this one", not a number, except after a place word.
      const placeBefore = prev === AYAH || prev === JUZ || prev === PAGE || prev === SURAH || prev === 'repeat';
      if (run.length === 1 && run[0] === 'one' && !placeBefore) {
        i = k - 1;
        continue;
      }
      const value = runValue(run);
      if (value !== null) out.push(String(value));
      i = k - 1;
      continue;
    }
    if (FILLER.has(w)) continue;
    out.push(w);
  }
  return out;
}

const isDigits = (w: string | undefined): w is string => w !== undefined && /^\d+$/.test(w);

// ---- Surah names, matched by sound ----

const ARTICLE = /^(?:ash|ath|adh|al|an|ar|as|at|az|ad)(?=[a-z]{3})/;

/** A name squashed to how it sounds, so "Yaseen", "Ya Sin" and "Yasin" agree. */
export function nameSound(value: string): string {
  let s = clean(value).replace(/[^a-z]/g, '');
  s = s.replace(ARTICLE, '');
  s = s
    .replace(/ee|ii|ie/g, 'i')
    .replace(/oo|ou|uu/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/kh/g, 'k')
    .replace(/q/g, 'k')
    .replace(/ph/g, 'f')
    .replace(/(?!^)y/g, 'i')
    .replace(/(.)\1+/g, '$1')
    .replace(/h$/, '');
  return s;
}

function distance(a: string, b: string): number {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = row[0]!;
    row[0] = i;
    for (let k = 1; k <= b.length; k++) {
      const up = row[k]!;
      row[k] = Math.min(row[k]! + 1, row[k - 1]! + 1, diag + (a[i - 1] === b[k - 1] ? 0 : 1));
      diag = up;
    }
  }
  return row[b.length]!;
}

const soundCache = new WeakMap<readonly VoiceChapter[], { id: number; sounds: string[] }[]>();

function chapterSounds(chapters: readonly VoiceChapter[]) {
  let list = soundCache.get(chapters);
  if (!list) {
    list = chapters.map((c) => ({
      id: c.id,
      sounds: [nameSound(c.nameSimple), nameSound(c.translatedName.replace(/^the\s+/i, ''))].filter((s) => s.length > 0),
    }));
    soundCache.set(chapters, list);
  }
  return list;
}

/**
 * The surah these words name, or null. `strict` (for a name said with no "surah" before it)
 * asks for a closer match, so an ordinary word is not taken for a surah.
 */
export function matchSurah(words: readonly string[], chapters: readonly VoiceChapter[], strict = false): number | null {
  if (words.length === 0) return null;
  if (words.length === 1 && isDigits(words[0])) {
    const n = Number(words[0]);
    return chapters.some((c) => c.id === n) ? n : null;
  }
  if (words.some((w) => isDigits(w))) return null;
  const said = nameSound(words.join(''));
  if (said.length < 2) return null;
  let best: { id: number; score: number } | null = null;
  let second = Infinity;
  for (const c of chapterSounds(chapters)) {
    const score = Math.min(...c.sounds.map((s) => distance(said, s) / Math.max(said.length, s.length)));
    if (!best || score < best.score) {
      if (best) second = Math.min(second, best.score);
      best = { id: c.id, score };
    } else if (c.id !== best.id) second = Math.min(second, score);
  }
  if (!best) return null;
  const limit = strict ? 0.2 : 0.34;
  if (best.score > limit) return null;
  // Two surahs that sound alike ("An-Nas", "An-Nisa"): only an exact match decides.
  if (best.score > 0 && second - best.score < 0.1) return null;
  return best.id;
}

// ---- Places: surah, ayah, juz, page ----

function ayahIn(ctx: VoiceContext, chapter: number | null, verse: number): VoiceCommand | null {
  const c = ctx.chapters.find((x) => x.id === chapter);
  return c && verse >= 1 && verse <= c.versesCount ? { type: 'jumpAyah', chapter: c.id, verse } : null;
}

/** Words up to the next place word or number. */
function nameAt(t: readonly string[], from: number): string[] {
  const out: string[] = [];
  for (let i = from; i < t.length; i++) {
    const w = t[i]!;
    if (w === AYAH || w === JUZ || w === PAGE || w === SURAH || isDigits(w)) break;
    out.push(w);
  }
  return out;
}

function place(t: readonly string[], ctx: VoiceContext): VoiceCommand | null | undefined {
  const at = (w: string) => t.indexOf(w);
  const numberAfter = (i: number) => (isDigits(t[i + 1]) ? Number(t[i + 1]) : null);

  const keyed = t.find((w) => /^\d+:\d+$/.test(w));
  if (keyed) {
    const [c, v] = keyed.split(':').map(Number);
    return ayahIn(ctx, c!, v!);
  }

  const juzAt = at(JUZ);
  if (juzAt >= 0) {
    // "juz amma" is the thirtieth.
    const n = t[juzAt + 1] === 'amma' ? JUZ_COUNT : numberAfter(juzAt) ?? (isDigits(t[juzAt - 1]) ? Number(t[juzAt - 1]) : null);
    return n !== null && n >= 1 && n <= JUZ_COUNT ? { type: 'jumpJuz', juz: n } : null;
  }

  const pageAt = at(PAGE);
  if (pageAt >= 0) {
    const n = numberAfter(pageAt);
    // "next page" is not something the voice can do yet: say so rather than move an ayah.
    if (n === null) return null;
    return n >= 1 && n <= PAGE_COUNT ? { type: 'jumpPage', page: n } : null;
  }

  const surahAt = at(SURAH);
  const ayahAt = at(AYAH);

  if (surahAt >= 0) {
    // "next surah", "previous surah"
    const before = t[surahAt - 1];
    if (before && NEXT.has(before)) return chapterBy(ctx, ctx.currentChapter + 1);
    if (before && PREVIOUS.has(before)) return chapterBy(ctx, ctx.currentChapter - 1);
    const afterName = isDigits(t[surahAt + 1]) ? [t[surahAt + 1]!] : nameAt(t, surahAt + 1);
    // "ayah 255 of surah al baqarah" or "surah al baqarah ayah 255" or "surah baqarah 255"
    const chapter = matchSurah(afterName, ctx.chapters);
    if (chapter === null) return null;
    const verseFrom = surahAt + 1 + afterName.length;
    let verse: number | null = null;
    if (ayahAt >= 0) verse = numberAfter(ayahAt) ?? (isDigits(t[ayahAt - 1]) ? Number(t[ayahAt - 1]) : null);
    else if (isDigits(t[verseFrom])) verse = Number(t[verseFrom]);
    if (verse === null) return ayahAt >= 0 ? null : { type: 'jumpChapter', chapter };
    return ayahIn(ctx, chapter, verse);
  }

  if (ayahAt >= 0) {
    const before = t[ayahAt - 1];
    // "next ayah", "previous ayah" are plain commands, not places.
    if (before && (NEXT.has(before) || PREVIOUS.has(before))) return undefined;
    const verse = numberAfter(ayahAt);
    if (verse === null) return undefined;
    // A name after ("ayah 255 baqarah") or before ("baqarah ayah 255"), else this surah.
    const after = nameAt(t, ayahAt + 2);
    const beforeName = t.slice(0, ayahAt).filter((w) => !isDigits(w));
    const named = after.length ? after : beforeName;
    const chapter = named.length ? matchSurah(named, ctx.chapters) : ctx.currentChapter;
    return chapter === null ? null : ayahIn(ctx, chapter, verse);
  }

  // No place word: "baqarah 255", "2 255", or a surah name on its own ("yaseen").
  const last = t[t.length - 1];
  if (t.length >= 2 && isDigits(last)) {
    const head = t.slice(0, -1);
    const chapter = matchSurah(head, ctx.chapters, true);
    if (chapter !== null) return ayahIn(ctx, chapter, Number(last));
  }
  if (t.length > 0 && t.length <= 4 && !t.some((w) => PLAIN_WORDS.has(w))) {
    const chapter = matchSurah(t, ctx.chapters, true);
    if (chapter !== null) return { type: 'jumpChapter', chapter };
  }
  return undefined;
}

function chapterBy(ctx: VoiceContext, id: number): VoiceCommand | null {
  return ctx.chapters.some((c) => c.id === id) ? { type: 'jumpChapter', chapter: id } : null;
}

// ---- Plain commands ----

const PLAY = new Set(['play', 'resume', 'continue', 'start', 'unpause', 'recite', 'listen', 'begin']);
const PAUSE = new Set(['pause', 'stop', 'hold', 'wait', 'quiet', 'silence', 'shh', 'enough', 'halt']);
const NEXT = new Set(['next', 'forward', 'skip', 'ahead', 'onward', 'following']);
const PREVIOUS = new Set(['previous', 'prev', 'back', 'last', 'before', 'earlier', 'backward', 'backwards', 'rewind']);
const SLOWER = new Set(['slower', 'slow', 'slowly']);
const FASTER = new Set(['faster', 'quicker', 'quick', 'quickly', 'fast']);
const NORMAL = new Set(['normal', 'regular', 'default', 'usual', 'reset']);
const NO = new Set(['no', 'dont', 'off', 'not', 'without']);
const PLAIN_WORDS = new Set([
  ...PLAY, ...PAUSE, ...NEXT, ...PREVIOUS, ...SLOWER, ...FASTER, ...NORMAL, 'repeat', 'repeating', 'loop', 'speed', 'up', 'down',
]);

function plain(t: readonly string[]): VoiceCommand | null {
  if (t.length === 0 || t.length > MAX_PLAIN_WORDS) return null;
  const has = (set: Set<string>) => t.some((w) => set.has(w));

  if (t.includes('repeat') || t.includes('repeating') || t.includes('loop')) {
    if (has(NO) || has(PAUSE)) return { type: 'repeat', times: 1 };
    const n = t.find(isDigits);
    return n ? { type: 'repeat', times: Number(n) } : null;
  }
  if (has(NORMAL) && (t.includes('speed') || t.length === 1)) return { type: 'normalSpeed' };
  if (has(SLOWER) || (t.includes('speed') && t.includes('down')) || (t.includes('slow') && t.includes('down'))) return { type: 'slower' };
  if (has(FASTER) || (t.includes('speed') && t.includes('up'))) return { type: 'faster' };
  if (has(NEXT)) return { type: 'nextAyah' };
  if (has(PREVIOUS)) return { type: 'previousAyah' };
  if (has(PAUSE)) return { type: 'pause' };
  if (has(PLAY)) return { type: 'play' };
  return null;
}

// ---- Search ----

const SEARCH = /^(?:(?:hey|ok|okay|jariya|please|can you|could you|would you)\s+)*(?:search(?:\s+for)?|find(?:\s+me)?|look\s+(?:up|for)|look\s+up)\s+(?:the\s+word\s+)?(.+?)(?:\s+please)?$/;

/** The one command these words ask for, or null when nothing was understood. */
export function parseVoiceCommand(transcript: string, ctx: VoiceContext): VoiceCommand | null {
  const text = clean(transcript);
  if (!text) return null;
  const search = SEARCH.exec(text);
  if (search?.[1]?.trim()) return { type: 'search', query: search[1].trim() };
  const t = tokens(text);
  if (t.length === 0) return null;
  // "Repeat each ayah three times" names an ayah but is not a place.
  if (t.includes('repeat') || t.includes('repeating') || t.includes('loop')) return plain(t);
  const found = place(t, ctx);
  if (found !== undefined) return found;
  return plain(t);
}

/**
 * The first of the recogniser's guesses that is a command, with the guess it came from.
 * The recogniser lists its best guess first, so an earlier guess wins.
 */
export function parseHeard(transcripts: readonly string[], ctx: VoiceContext): { command: VoiceCommand; heard: string } | null {
  for (const heard of transcripts) {
    const command = parseVoiceCommand(heard, ctx);
    if (command) return { command, heard };
  }
  return null;
}

/** Commands that end in a name, number or query: the speaker may still be saying the rest. */
export function mayGoOn(command: VoiceCommand): boolean {
  return command.type.startsWith('jump') || command.type === 'search' || command.type === 'repeat';
}

/** Words to tell the phone's recogniser to expect: the surah names and the place words. */
export function voiceVocabulary(chapters: readonly Pick<Chapter, 'nameSimple'>[]): string[] {
  const names = chapters.map((c) => c.nameSimple.replace(/[-’']/g, ' ').replace(/\s+/g, ' ').trim());
  return [...new Set(['ayah', 'surah', 'juz', ...names])];
}
