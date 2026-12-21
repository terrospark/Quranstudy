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
  /** KFGQPC QCF V2 page-font glyph sequence for authentic printed Mushaf rendering. */
  codeV2?: string;
  /** The QCF V2 printed page number (1..604) corresponding to `codeV2`. */
  v2Page?: number;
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
  hizbNumber?: number;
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

export interface QuranSearchHit {
  resultType?: string;
  key: string;
  name: string;
  arabic?: string;
}

export interface QuranSearchResponse {
  pagination?: {
    currentPage?: number;
    nextPage?: number | null;
    totalPages?: number;
    totalRecords?: number;
  };
  result?: {
    navigation?: unknown[];
    verses?: QuranSearchHit[];
  };
}

export type ReciterKind = "ayah" | "chapter";
export type ReciterSource = "qf" | "alquranCloud" | "mp3quran";
export type ReciterId = number | string;

export interface Reciter {
  id: ReciterId;
  name: string;
  style: string | null;
  kind: ReciterKind;
  source: ReciterSource;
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
  /** Absolute positions within a shared chapter file; absent for ayah-by-ayah files. */
  startMs?: number;
  endMs?: number;
}

export type DailyPortionUnit = "ayahs" | "pages" | "juz" | "minutes";
/** How a Learner completes the day: read, memorize, or either (the first one finished). */
export type PortionWays = "read" | "memorize" | "either";
export type PortionWay = "read" | "memorize";
export type MemorizeUnit = "ayahs" | "pages";

export interface DailyPortionSettings {
  unit: DailyPortionUnit;
  amount: number;
  ways: PortionWays;
  memorizeUnit: MemorizeUnit | null;
  memorizeAmount: number | null;
  memorizeStartPosition: string | null;
  reminderTime: string | null;
  timezone: string;
  /** Morning and evening adhkar count as part of the day. */
  includeAdhkar: boolean;
}

export interface DailyPortionToday {
  date: string;
  amountDone: number;
  completed: boolean;
  /** Which way finished the day first; null while the day is open. */
  completedBy: PortionWay | null;
  /** Ayat of today's memorize slice ticked so far. */
  memorizeDone: number;
  /** Morning adhkar done today. Only counted when `settings.includeAdhkar`. */
  adhkarMorning: boolean;
  /** Evening adhkar done today. */
  adhkarEvening: boolean;
}

export interface Streak {
  current: number;
  longest: number;
  graceAvailable: boolean;
  graceUsedOn: string | null;
}

export interface DailyPortionSlice {
  from: string;
  to: string;
  keys: string[];
  total: number;
  done: string[];
  remaining: number;
}

export interface DailyPortionState {
  settings: DailyPortionSettings | null;
  today: DailyPortionToday;
  streak: Streak;
  /** Null when no daily portion is set or the portion could not be worked out. */
  portion: DailyPortionSlice | null;
  /** Today's memorize slice; null when `ways` is `read`. */
  memorize: DailyPortionSlice | null;
  /** `content_unavailable` when Quran Foundation could not be reached. */
  portionError: string | null;
}

export type AgeBand = "under_13" | "13_17" | "18_plus";
export type ReadingLevel =
  | "cannot_read"
  | "learning_letters"
  | "reads_slowly"
  | "reads_fluently"
  | "memorizing";
export type LearningGoal =
  "learn_to_read" | "understand" | "memorize" | "daily_reading";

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

export type ConsentStatus = "none" | "pending" | "confirmed" | "revoked";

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

/** Your journey page: practice days, strength per surah and milestones. */
export interface HifzProfile {
  /** First day of memorizing, YYYY-MM-DD. */
  since: string | null;
  /** Days with any practice, ever. */
  daysTotal: number;
  /** Ayat practised per date in the requested month. */
  days: Record<string, number>;
  chapters: {
    chapter: number;
    strength: "firm" | "steady" | "revise" | null;
    memorized: number;
    learning: number;
    lastReviewedAt: string | null;
  }[];
  milestones: {
    key: string;
    earnedAt: string | null;
    have: number;
    need: number;
  }[];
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

// ---- QHVLE Phase 1: reading habit engine ------------------------------------

export interface HabitDayStat {
  date: string;
  qualifying: boolean;
  target_met: boolean;
  ayahs_read: number;
  seconds: number;
}

export interface HabitMetrics {
  consistency_pct: number;
  goal_completion_pct: number;
  qualifying_days_7: number;
  qualifying_days_28: number;
  target_days_7: number;
  target_days_28: number;
  sessions_7: number;
  active_seconds_7: number;
  window_days: number;
  last_qualifying_date: string | null;
  inactivity_days: number | null;
  weekly_consistent: boolean;
}

export type GoalAdjustment =
  "increase_5" | "maintain" | "reduce_10" | "restart" | "none";
export type RecoveryMode =
  "none" | "smaller_goal" | "manageable_restart" | "reassess";

export interface GoalRecommendation {
  adjustment: GoalAdjustment;
  recommendedAmount: number;
  reason: string;
  autoApply?: false;
  algo_version?: string;
  created_at?: string;
  current_amount?: number;
}

export interface HabitRecovery {
  mode: RecoveryMode;
  recommendedAmount: number | null;
  reason: string;
}

export interface HabitGoal {
  unit: DailyPortionUnit;
  amount: number;
  fixed: boolean;
  max_daily_target: number | null;
}

export interface HabitDashboard {
  today: HabitDayStat & { date: string };
  goal: HabitGoal;
  metrics: HabitMetrics;
  recovery: HabitRecovery;
  recommendation: GoalRecommendation;
}

export interface HabitConsistency {
  date: string;
  consistency_28d: number;
  goal_completion_28d: number;
  qualifying_days_7: number;
  qualifying_days_28: number;
  sessions_7: number;
  active_seconds_7: number;
  weekly_consistent: boolean;
  days: HabitDayStat[];
}

export interface HabitGoalResponse {
  goal: HabitGoal;
  pending: GoalRecommendation | null;
}

/** A completed reading session for the habit engine (spec §4.2). */
export interface ReadingSessionInput {
  requestId: string;
  startedAt: string;
  endedAt: string;
  startSurah?: number;
  startAyah?: number;
  endSurah?: number;
  endAyah?: number;
  ayahsCompleted: number;
  pagesCompleted?: number;
  activeDurationSeconds: number;
  readingMode?: string;
}

export interface LoggedSession {
  id: string;
  date: string;
  ayahs_completed: number;
  created_at: string;
}

/** Response of `POST /habits/recalculate`: the fresh proposal, not a dashboard. */
export interface HabitRecalculation {
  date: string;
  recommendation: GoalRecommendation;
  recovery: HabitRecovery;
  metrics: HabitMetrics;
}

/** QHVLE Phase 5 — one-call aggregate learner profile (spec §16-19). */
export interface ProfileVocabulary {
  introduced: number;
  learning: number;
  establishedMastered: number;
  total: number;
  due: number;
  stageCounts: Record<string, number>;
  dimensions: {
    recognition: number | null;
    meaning: number | null;
    context: number | null;
    retention: number | null;
  };
}

export interface ProfileHabit {
  goal: {
    unit: string;
    amount: number;
    fixed: boolean;
    max_daily_target: number | null;
  };
  consistency_28d: number;
  goal_completion_28d: number;
  qualifying_days_7: number;
  qualifying_days_28: number;
  weekly_consistent: boolean;
  last_qualifying_date: string | null;
}

/** §19 progress analytics. A null metric means "not yet assessed" (spec :1409). */
export interface ProfileAnalytics {
  readingFrequency: number;
  targetCompletion: number;
  avgReadingSeconds: number | null;
  wordsIntroduced: number;
  wordsRetained: number;
  recallAccuracy: number | null;
  reviewDays28: number;
  contextualUnderstanding: number | null;
}

export interface LearnerProfile {
  identity: {
    id: string;
    kind: string;
    displayName: string;
    ageBand: string | null;
    level: string | null;
    goal: string | null;
    childMode: boolean;
    avatarKey: string | null;
    createdAt: string;
    timezone: string | null;
  };
  date: string;
  reading: {
    ayat_read: number;
    seconds: number;
    chapters: ChapterRead[];
    last_position: string | null;
  };
  habit: ProfileHabit | null;
  vocabulary: ProfileVocabulary;
  hifz: { memorized: number; learning: number };
  todayPlan: {
    id: string;
    date: string;
    status: string;
    reading: unknown;
    vocabulary: {
      dueReviews: number;
      newWords: number;
      contextExercises: number;
    };
    estimatedDurationMinutes: number | null;
  } | null;
  analytics: ProfileAnalytics;
  algorithmVersion: string;
  /** Forgiving streak — one missed day is pardoned, two break it. */
  streak: {
    current: number;
    longest: number;
    lastCompleted: string | null;
    graceAvailable: boolean;
  };
  /** 28-day activity window (one entry per day). */
  activity: ProfileActivityDay[];
  /** Hifz per-surah/juz breakdown + memorization target. */
  hifzDetail: {
    chapters: { chapter: number; learning: number; memorized: number }[];
    juzs: { juz: number; learning: number; memorized: number }[];
    target: {
      scope: "juz" | "surahs" | null;
      juz: number | null;
      fromChapter: number | null;
      toChapter: number | null;
      weeklyPace: number | null;
      memorizedInScope: number;
      thisWeek: number;
      paceStatus: "on_pace" | "behind" | null;
    } | null;
  };
  badges: { badgeKey: string; awardedAt: string }[];
  lessons: { lessonId: string; stars: number }[];
  planHistory: {
    id: string;
    date: string;
    status: string;
    activitiesTotal: number;
    activitiesCompleted: number;
  }[];
  /** Curated daily reflection reference (verse key only, no Quran text). */
  reflection: { from: string; to: string };
}

export interface ProfileActivityDay {
  date: string;
  ayahsRead: number;
  seconds: number;
  sessions: number;
  targetMet: boolean;
  restDay: boolean;
  dailyPortionCompleted: boolean;
}
