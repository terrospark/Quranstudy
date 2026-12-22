/**
 * Pure helpers for the Ayah Lesson screen (ADR 0009). The server sends only Mushaf references
 * (`chapter:verse:word`); every letter, word, ayah and meaning the Learner sees is read here from
 * Quran Foundation's verse data, exactly as it arrives.
 */
import type { Verse, Word } from '../../api/types';

export interface MushafWordRef {
  verseKey: string;
  location: string;
}

/** The Mushaf word at `location` ("1:1:3"), or undefined if the verse is not loaded or it is an ayah marker. */
export function mushafWord(verses: ReadonlyMap<string, Verse>, location: string): Word | undefined {
  const verseKey = location.split(':').slice(0, 2).join(':');
  const word = verses.get(verseKey)?.words.find((w) => w.location === location);
  return word && word.charType !== 'end' ? word : undefined;
}

/** Quran Foundation's word-by-word meaning, trimmed; null when it has none. */
export function quranFoundationGloss(word: Word | undefined): string | null {
  const text = word?.translation?.text?.trim();
  return text ? text : null;
}

/** Glosses that read the same to a Learner ("(of) Allah" and "of Allah") count as one. */
function sameReading(gloss: string): string {
  return gloss
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export interface MeaningOption {
  location: string;
  gloss: string;
}

export interface MeaningQuestion {
  location: string;
  options: MeaningOption[];
  answerIndex: number;
}

/** A small stable hash, so the answer's position is the same on every render and every replay. */
function stableHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The meaning question for one drill, or null when it cannot be asked fairly: the word or a
 * distractor has no Quran Foundation gloss, or two options would read the same.
 */
export function buildMeaningQuestion(
  drill: { id: string; location: string; distractors: readonly MushafWordRef[] },
  verses: ReadonlyMap<string, Verse>,
): MeaningQuestion | null {
  const refs = [drill.location, ...drill.distractors.map((d) => d.location)];
  const options: MeaningOption[] = [];
  const seen = new Set<string>();
  for (const location of refs) {
    const gloss = quranFoundationGloss(mushafWord(verses, location));
    if (!gloss) return null;
    const key = sameReading(gloss);
    if (!key || seen.has(key)) return null;
    seen.add(key);
    options.push({ location, gloss });
  }
  if (options.length < 3) return null;
  // Rotate so the right answer is not always first.
  const shift = stableHash(drill.id) % options.length;
  const rotated = options.map((_, i) => options[(i + shift) % options.length]!);
  return {
    location: drill.location,
    options: rotated,
    answerIndex: rotated.findIndex((o) => o.location === drill.location),
  };
}

/** The same question with its meanings in other places, so asking again tests the word, not the spot. */
export function turned(q: MeaningQuestion, by: number): MeaningQuestion {
  const n = q.options.length;
  const shift = ((by % n) + n) % n;
  return {
    ...q,
    options: q.options.map((_, i) => q.options[(i + shift) % n]!),
    answerIndex: (q.answerIndex - shift + n) % n,
  };
}

/** The verse keys a lesson needs from Quran Foundation, each once, in lesson order. */
export function lessonVerseKeys(session: {
  beats: {
    encounter: { ayahs: readonly { verseKey: string }[] };
    drills: readonly { verseKey: string; distractors: readonly MushafWordRef[] }[];
    unlockAyah: { verseKey: string } | null;
  };
}): string[] {
  const keys = new Set<string>();
  for (const a of session.beats.encounter.ayahs) keys.add(a.verseKey);
  for (const d of session.beats.drills) {
    keys.add(d.verseKey);
    for (const x of d.distractors) keys.add(x.verseKey);
  }
  if (session.beats.unlockAyah) keys.add(session.beats.unlockAyah.verseKey);
  return [...keys];
}

/** The longest ayah (in words with a gloss) a Learner is asked to read back in one go. */
export const RENDER_BACK_MAX_WORDS = 12;

export interface RenderBackSlot {
  location: string;
  gloss: string;
  /** Glosses that read the same share a key, so either tile is right. */
  key: string;
}

export interface RenderBackTile {
  key: string;
  gloss: string;
  /** How many slots this tile fills; it leaves the tray once they are all filled. */
  uses: number;
}

export interface RenderBack {
  verseKey: string;
  /** In Mushaf order, right to left. Words without a Quran Foundation gloss are not slots. */
  slots: RenderBackSlot[];
  /** Each distinct gloss of the ayah once, in a stable shuffled order. */
  tiles: RenderBackTile[];
}

/**
 * "Read it back to the Malam" (ADR 0009): the Learner gives the meaning of each word of the ayah,
 * in order, choosing from the ayah's own Quran Foundation glosses. Null when the ayah cannot be
 * read back fairly: fewer than two glossed words, more than RENDER_BACK_MAX_WORDS, or only one
 * distinct meaning.
 */
export function buildRenderBack(verse: Verse): RenderBack | null {
  const slots: RenderBackSlot[] = [];
  for (const word of verse.words) {
    if (word.charType === 'end') continue;
    const gloss = quranFoundationGloss(word);
    if (!gloss) continue;
    const key = sameReading(gloss);
    if (!key) continue;
    slots.push({ location: word.location, gloss, key });
  }
  if (slots.length < 2 || slots.length > RENDER_BACK_MAX_WORDS) return null;
  const byKey = new Map<string, RenderBackTile>();
  for (const s of slots) {
    const tile = byKey.get(s.key);
    if (tile) tile.uses += 1;
    else byKey.set(s.key, { key: s.key, gloss: s.gloss, uses: 1 });
  }
  if (byKey.size < 2) return null;
  const tiles = [...byKey.values()]
    .map((tile) => ({ tile, order: stableHash(`${verse.verseKey}|${tile.key}`) }))
    .sort((a, b) => a.order - b.order || a.tile.key.localeCompare(b.tile.key))
    .map((x) => x.tile);
  // A tray that happens to come out in reading order would give the answer away; turn it once.
  if (tiles.every((t, i) => t.key === slots[i]?.key) && tiles.length > 1) tiles.push(tiles.shift()!);
  return { verseKey: verse.verseKey, slots, tiles };
}

/** Whether a tile is right for a slot: glosses that read the same count as one. */
export function tileFits(slot: RenderBackSlot, tile: RenderBackTile): boolean {
  return slot.key === tile.key;
}
