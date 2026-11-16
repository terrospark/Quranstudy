export interface Chapter {
  id: number;
  nameSimple: string;
  nameArabic: string;
  translatedName: string;
  versesCount: number;
  revelationPlace: string;
  firstPage: number;
  bismillahPre: boolean;
}

export interface Juz {
  number: number;
  /** chapter -> "first-last" verse range within this juz. */
  verseMapping: Record<number, string>;
}

export interface WordText {
  text: string;
  languageName: string;
}

export interface Word {
  position: number;
  /** "word" or "end" (the ayah-number marker). */
  charType: string;
  textUthmani: string;
  /** Quran Foundation Tajweed markup for Uthmani word text, when requested. */
  textTajweed?: string;
  /** Modern Arabic spelling with harakat; falls back to Uthmani when unavailable. */
  textImlaei: string;
  /** The IndoPak spelling; the Uthmani one when the source has none. */
  textIndopak: string;
  translation: WordText;
  transliteration: WordText;
  audioUrl: string | null;
  pageNumber: number;
  lineNumber: number;
  location: string;
}

export interface VerseTranslation {
  resourceId: number;
  text: string;
  resourceName: string;
}

export interface Verse {
  id: number;
  verseKey: string;
  verseNumber: number;
  textUthmani: string;
  pageNumber: number;
  juzNumber: number;
  words: Word[];
  translations: VerseTranslation[];
}

export interface Pagination {
  currentPage: number;
  nextPage: number | null;
  totalPages: number;
}

export interface VersePage {
  verses: Verse[];
  pagination: Pagination;
}

export interface Reciter {
  id: number;
  name: string;
  style: string | null;
}

export interface WordSegment {
  position: number;
  startMs: number;
  endMs: number;
}

export interface AyahAudio {
  verseKey: string;
  url: string;
  segments: WordSegment[];
}

export type WirdUnit = 'ayahs' | 'pages' | 'minutes';

export interface WirdSettings {
  unit: WirdUnit;
  amount: number;
  reminderTime: string | null;
  timezone: string;
}

export interface WirdToday {
  date: string;
  amountDone: number;
  completed: boolean;
}

export interface Streak {
  current: number;
  longest: number;
  graceAvailable: boolean;
  graceUsedOn: string | null;
}

export interface WirdPortion {
  from: string;
  to: string;
  keys: string[];
  total: number;
  done: string[];
  remaining: number;
}

export interface WirdState {
  settings: WirdSettings | null;
  today: WirdToday;
  streak: Streak;
  /** Null when no wird is set or the portion could not be worked out. */
  portion: WirdPortion | null;
  /** `content_unavailable` when Quran Foundation could not be reached. */
  portionError: string | null;
}

export type AgeBand = 'under_13' | '13_17' | '18_plus';
export type ReadingLevel =
  | 'cannot_read'
  | 'learning_letters'
  | 'reads_slowly'
  | 'reads_fluently'
  | 'memorizing';
export type LearningGoal = 'learn_to_read' | 'understand' | 'memorize' | 'daily_reading';

export interface Learner {
  id: string;
  /** 'self' or 'child'. */
  kind: string;
  /** The learner's nickname (called `nickname` on the wire). */
  displayName: string;
  ageBand: AgeBand;
  level: ReadingLevel;
  goal: LearningGoal;
  childMode: boolean;
  avatarKey: string | null;
}

export interface Account {
  id: string;
  /** 'learner' or 'parent'. */
  role: string;
  displayName: string | null;
}

export type ConsentStatus = 'none' | 'pending' | 'confirmed' | 'revoked';

export interface Me {
  account: Account | null;
  learners: Learner[];
  consent: ConsentStatus;
  email: string | null;
}

export interface Reflection {
  from: string;
  to: string;
}

export interface ProgressCount {
  key: number;
  learning: number;
  memorized: number;
  lastReviewedAt: string | null;
}

export interface HifzSummary {
  /** Total memorized ayahs across all chapters. */
  memorized: number;
  /** Total ayahs being learned across all chapters. */
  learning: number;
  chapters: Record<number, ProgressCount>;
  juzs: Record<number, ProgressCount>;
}

/** One surah's reads: how many distinct ayat, the furthest ayah and the latest day. */
export interface ChapterRead {
  chapter: number;
  read: number;
  lastVerse: number;
  lastDate: string;
}

export interface ReadingStats {
  /** Distinct ayat read at least once. */
  ayatRead: number;
  /** 10 per Arabic letter read; null when the server could not reach the Quran text. */
  points: number | null;
  /** Foreground seconds spent in the reader. */
  seconds: number;
  chapters: ChapterRead[];
}

export const TOTAL_AYAT = 6236;
