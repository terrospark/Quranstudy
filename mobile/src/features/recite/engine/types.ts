/** One sound the model heard: its symbol, the model's confidence in it, and when it was said. */
export interface HeardSymbol {
  s: string;
  p: number;
  tMs: number;
}

/** What the listener reports for one analysed window of audio. */
export interface SymbolEvent {
  windowStartMs: number;
  windowEndMs: number;
  emittedMs: number;
  symbols: HeardSymbol[];
}

/** The sounds one passage word is expected to make, in each way it can be reached. */
export interface ExpectedWord {
  /** The passage word's own key. */
  key: string;
  /** Inside a running ayah. */
  mid: string;
  /** When the reciter pauses on it. */
  stop: string;
  /** When the reciter begins again from it. */
  start: string;
  /** First word of an ayah run on from the previous ayah; null for every other word. */
  joined: string | null;
}

export interface Openers {
  istiadha: string[];
  basmalah: string[];
}

/** One word of a reference file: [mid, stop, start, joined]; a null stop or start is the same as mid. */
export type ReferenceWord = [mid: string, stop: string | null, start: string | null, joined: string | null];

/** A surah's reference file, as written by tools/recite/build_reference.py (format version 1). */
export interface SurahReference {
  chapter: number;
  /** One list of words per ayah, in order; the ayah's number is its index + 1. */
  ayat: ReferenceWord[][];
}
