// Parsers never throw: anything missing or of the wrong type falls back to the
// same default the Flutter app used. Quran text is kept exactly as received.
import type {
  HifzProfile,
  AgeBand,
  AyahAudio,
  Chapter,
  ConsentStatus,
  HifzSummary,
  Juz,
  Learner,
  LearningGoal,
  Me,
  Pagination,
  ProgressCount,
  ReadingLevel,
  ReadingStats,
  Reciter,
  Reflection,
  Streak,
  Verse,
  VersePage,
  VerseTranslation,
  Word,
  DailyPortionSlice,
  DailyPortionSettings,
  DailyPortionState,
  DailyPortionToday,
  DailyPortionUnit,
  MemorizeUnit,
  PortionWay,
  PortionWays,
  WordSegment,
  WordText,
} from "./types";

type Json = Record<string, unknown>;

const isObj = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const obj = (v: unknown): Json => (isObj(v) ? v : {});
const objs = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObj) : []);

function int(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === "string" && /^\s*-?\d+\s*$/.test(v)) return parseInt(v, 10);
  return fallback;
}
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null =>
  typeof v === "string" ? v : null;
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String) : [];
const oneOf = <T extends string>(
  v: unknown,
  all: readonly T[],
  fallback: T,
): T => all.find((a) => a === v) ?? fallback;
const oneOfOrNull = <T extends string>(
  v: unknown,
  all: readonly T[],
  fallback: T | null = null,
): T | null => all.find((a) => a === v) ?? fallback;

export function parseChapter(json: unknown): Chapter {
  const j = obj(json);
  const pages = j.pages;
  return {
    id: int(j.id),
    nameSimple: str(j.name_simple),
    nameArabic: str(j.name_arabic),
    translatedName: str(obj(j.translated_name).name),
    versesCount: int(j.verses_count),
    revelationPlace: str(j.revelation_place),
    firstPage: int(Array.isArray(pages) ? pages[0] : undefined, 1),
    bismillahPre: j.bismillah_pre === true,
  };
}

export function parseJuz(json: unknown): Juz {
  const j = obj(json);
  const verseMapping: Record<number, string> = {};
  for (const [k, v] of Object.entries(obj(j.verse_mapping)))
    verseMapping[int(k)] = String(v);
  return { number: int(j.juz_number), verseMapping };
}

function parseWordText(json: unknown): WordText {
  const j = obj(json);
  return { text: str(j.text), languageName: str(j.language_name) };
}

/**
 * Word files are named `CCC_VVV_PPP.mp3` by the word's own position. QF's `audio_url` skips a
 * number after each waqf sign, so it can name the next word's file. The server corrects this
 * (server/src/content/audioUrls.ts); this repeats it for responses an older server sent that
 * the device may still hold in its HTTP cache.
 */
function wordAudioUrl(url: string | null, location: string): string | null {
  const m = /^(\d{1,3}):(\d{1,3}):(\d{1,3})$/.exec(location);
  if (!url || !m) return url;
  const file = m
    .slice(1, 4)
    .map((n) => n.padStart(3, "0"))
    .join("_");
  const named = /\d{3}_\d{3}_\d{3}\.mp3$/;
  if (named.test(url)) return url.replace(named, `${file}.mp3`);
  // Some words come with no file name at all (36:52:7 → "https://verses.quran.com/").
  const origin = /^https?:\/\/[^/]+/.exec(url)?.[0];
  return origin ? `${origin}/wbw/${file}.mp3` : url;
}

// One verse-end marker is on the wrong line in the quran.com feeds: 84:21:6 is on line 14 of page
// 589 but its closing marker 84:21:7 is on line 13, which runs the reading order backwards and
// makes line 13 16.5em wide (a full printed line is ~15.6em). Put it on the line of the word it closes.
//
// Do not "align" 2:181:5, 8:6:10, 29:33:11 or 36:52:10 with quran.com web: web has each one line too
// early (lines 14/11/5/12), which stretches that line to 17.1–18.2em and leaves the next at
// 13.3–14.1em. The authenticated feed already has them where the page fonts need them (15/12/6/13).
const V2_LINE_OVERRIDES: Record<string, number> = {
  "84:21:7": 14,
};

/**
 * `madaniLines` (default) applies the Madani page-font line fixes above. Pass false for any other
 * printed layout (the IndoPak print), whose `line_number` already belongs to that print.
 */
export function parseWord(json: unknown, madaniLines = true): Word {
  const j = obj(json);
  const location = str(j.location);
  return {
    position: int(j.position),
    charType: str(j.char_type_name),
    textUthmani: str(j.text_uthmani ?? j.text),
    ...(typeof j.text_uthmani_tajweed === "string"
      ? { textTajweed: j.text_uthmani_tajweed }
      : {}),
    textImlaei: str(j.text_imlaei ?? j.text_uthmani ?? j.text),
    textIndopak: str(j.text_indopak ?? j.text_uthmani ?? j.text),
    ...(typeof j.code_v2 === "string" && j.code_v2.length > 0
      ? { codeV2: j.code_v2 }
      : {}),
    ...(j.v2_page != null ? { v2Page: int(j.v2_page) } : {}),
    translation: parseWordText(j.translation),
    transliteration: parseWordText(j.transliteration),
    audioUrl: wordAudioUrl(strOrNull(j.audio_url), str(j.location)),
    pageNumber: int(j.page_number),
    lineNumber:
      (madaniLines ? V2_LINE_OVERRIDES[location] : undefined) ??
      int(j.line_number),
    location,
  };
}

function parseTranslation(json: unknown): VerseTranslation {
  const j = obj(json);
  return {
    resourceId: int(j.resource_id),
    text: str(j.text),
    resourceName: str(j.resource_name),
  };
}

export function parseVerse(json: unknown, madaniLines = true): Verse {
  const j = obj(json);
  return {
    id: int(j.id),
    verseKey: str(j.verse_key),
    verseNumber: int(j.verse_number),
    textUthmani: str(j.text_uthmani),
    pageNumber: int(j.page_number),
    juzNumber: int(j.juz_number),
    hizbNumber: int(j.hizb_number),
    words: objs(j.words).map((word) => parseWord(word, madaniLines)),
    translations: objs(j.translations).map(parseTranslation),
  };
}

export function parsePagination(json: unknown): Pagination {
  const j = obj(json);
  return {
    currentPage: int(j.current_page, 1),
    nextPage: j.next_page == null ? null : int(j.next_page),
    totalPages: int(j.total_pages, 1),
  };
}

export function parseVersePage(json: unknown, madaniLines = true): VersePage {
  const j = obj(json);
  return {
    verses: objs(j.verses).map((verse) => parseVerse(verse, madaniLines)),
    pagination: parsePagination(j.pagination),
  };
}

export function parseReciter(json: unknown): Reciter {
  const j = obj(json);
  return {
    id: int(j.id),
    name: str(j.reciter_name),
    style: strOrNull(j.style),
    kind: "ayah",
    source: "qf",
  };
}

export function parseChapterReciter(json: unknown): Reciter {
  const j = obj(json);
  const style = obj(j.style);
  return {
    id: int(j.id),
    name: str(j.name) || str(j.reciter_name),
    style: strOrNull(style.name) ?? strOrNull(j.style),
    kind: "chapter",
    source: "qf",
  };
}

/** A timed Hafs recitation from mp3quran.net: one file per surah, with ayah timings. */
export function parseMp3QuranReciter(json: unknown): Reciter {
  const j = obj(json);
  return {
    id: int(j.id),
    name: str(j.name) || str(j.arabic_name),
    style: strOrNull(j.style),
    kind: "chapter",
    source: "mp3quran",
  };
}

export function parseAlQuranCloudReciter(json: unknown): Reciter {
  const j = obj(json);
  const id = str(j.id) || str(j.identifier);
  return {
    id,
    name: str(j.name) || str(j.englishName) || id,
    style: strOrNull(j.style),
    kind: "ayah",
    source: "alquranCloud",
  };
}

/** Keeps only well-formed `[position, startMs, endMs]` integer tuples. */
function parseSegments(v: unknown): WordSegment[] {
  if (!Array.isArray(v)) return [];
  const out: WordSegment[] = [];
  for (const e of v) {
    if (!Array.isArray(e) || e.length < 3) continue;
    const [position, startMs, endMs] = e as unknown[];
    if (
      Number.isInteger(position) &&
      Number.isInteger(startMs) &&
      Number.isInteger(endMs)
    ) {
      out.push({
        position: position as number,
        startMs: startMs as number,
        endMs: endMs as number,
      });
    }
  }
  return out;
}

export function parseAyahAudio(json: unknown): AyahAudio {
  const j = obj(json);
  return {
    verseKey: str(j.verse_key),
    url: str(j.url),
    segments: parseSegments(j.segments),
  };
}

/** How far upstream ayah and word times may disagree before one of them is treated as wrong. */
const TIMING_SLACK_MS = 500;
/** No ayah is recited faster than this; a shorter stretch is leftover space, not an ayah. */
const MIN_AYAH_MS = 1000;

/** Converts QF's one-file-per-chapter timestamps into the player's per-ayah interval model. */
export function parseChapterAudio(json: unknown): AyahAudio[] {
  const audioFile = obj(obj(json).audio_file);
  const url = str(audioFile.audio_url);
  if (!/^https?:\/\//.test(url)) return [];

  const timestamps = objs(audioFile.timestamps);
  // An untimed recording still plays: one entry for the whole surah, with no ayah intervals.
  if (timestamps.length === 0) {
    const chapter = int(audioFile.chapter_id, -1);
    return chapter >= 1 && chapter <= 114
      ? [{ verseKey: `${chapter}:1`, url, segments: [] }]
      : [];
  }
  const out: AyahAudio[] = [];
  for (const timestamp of timestamps) {
    const verseKey = str(timestamp.verse_key);
    let startMs = int(timestamp.timestamp_from, -1);
    let endMs = int(timestamp.timestamp_to, -1);
    if (!/^\d{1,3}:\d{1,3}$/.test(verseKey) || startMs < 0 || endMs <= startMs)
      continue;
    let segments = parseSegments(timestamp.segments).filter(
      (segment) => segment.endMs > segment.startMs,
    );

    // A few upstream entries repeat the previous ayah's times. Its words, when they come after that
    // ayah, say where it really is; otherwise it gets what is left, or is skipped if nothing is.
    const previousEnd = out[out.length - 1]?.endMs ?? 0;
    if (startMs < previousEnd - TIMING_SLACK_MS) {
      const first = segments[0];
      if (
        first &&
        segments.every(
          (segment) => segment.startMs >= previousEnd - TIMING_SLACK_MS,
        )
      ) {
        startMs = first.startMs;
        endMs = Math.max(...segments.map((segment) => segment.endMs));
      } else {
        startMs = previousEnd;
        segments = [];
      }
      if (endMs - startMs < MIN_AYAH_MS) continue;
    }

    // A word belongs to its own ayah's stretch: one reaching back before it is trimmed, one wholly
    // outside is dropped (the ayah still lights as a whole).
    const from = startMs;
    const to = endMs;
    const words = segments.flatMap((segment) => {
      if (segment.endMs <= from || segment.startMs >= to + TIMING_SLACK_MS)
        return [];
      return [
        segment.startMs < from - TIMING_SLACK_MS
          ? { ...segment, startMs: from }
          : segment,
      ];
    });
    out.push({ verseKey, url, startMs, endMs, segments: words });
  }
  return out;
}

const UNITS: readonly DailyPortionUnit[] = ["ayahs", "pages", "juz", "minutes"];
const WAYS: readonly PortionWays[] = ["read", "memorize", "either"];
const WAY: readonly PortionWay[] = ["read", "memorize"];
const MEMORIZE_UNITS: readonly MemorizeUnit[] = ["ayahs", "pages"];

export function parseDailyPortionSettings(json: unknown): DailyPortionSettings {
  const j = obj(json);
  return {
    unit: oneOf(j.unit, UNITS, "ayahs"),
    amount: int(j.amount, 1),
    ways: oneOf(j.ways, WAYS, "read"),
    memorizeUnit: oneOfOrNull(j.memorize_unit, MEMORIZE_UNITS),
    memorizeAmount: typeof j.memorize_amount === "number" ? int(j.memorize_amount, 1) : null,
    memorizeStartPosition: strOrNull(j.memorize_start_position),
    reminderTime: strOrNull(j.reminder_time),
    timezone: typeof j.timezone === "string" ? j.timezone : "Africa/Lagos",
    includeAdhkar: j.include_adhkar === true,
  };
}

export function parseDailyPortionToday(json: unknown): DailyPortionToday {
  const j = obj(json);
  return {
    date: str(j.date),
    amountDone: int(j.amount_done),
    completed: j.completed === true,
    completedBy: oneOfOrNull(
      j.completed_by,
      WAY,
      j.completed === true ? "read" : null,
    ),
    memorizeDone: int(j.memorize_done),
    adhkarMorning: j.adhkar_morning === true,
    adhkarEvening: j.adhkar_evening === true,
  };
}

export function parseStreak(json: unknown): Streak {
  const j = obj(json);
  return {
    current: int(j.current),
    longest: int(j.longest),
    graceAvailable: j.graceAvailable !== false,
    graceUsedOn: strOrNull(j.graceUsedOn),
  };
}

export function parseDailyPortionSlice(json: unknown): DailyPortionSlice {
  const j = obj(json);
  return {
    from: str(j.from),
    to: str(j.to),
    keys: strings(j.keys),
    total: int(j.total),
    done: strings(j.done),
    remaining: int(j.remaining),
  };
}

export function parseDailyPortion(json: unknown): DailyPortionState {
  const j = obj(json);
  return {
    settings: isObj(j.settings) ? parseDailyPortionSettings(j.settings) : null,
    today: parseDailyPortionToday(j.today),
    streak: parseStreak(j.streak),
    portion: isObj(j.portion) ? parseDailyPortionSlice(j.portion) : null,
    memorize: isObj(j.memorize) ? parseDailyPortionSlice(j.memorize) : null,
    portionError: strOrNull(j.portion_error),
  };
}

const AGE_BANDS: readonly AgeBand[] = ["under_13", "13_17", "18_plus"];
const LEVELS: readonly ReadingLevel[] = [
  "cannot_read",
  "learning_letters",
  "reads_slowly",
  "reads_fluently",
  "memorizing",
];
const GOALS: readonly LearningGoal[] = [
  "learn_to_read",
  "understand",
  "memorize",
  "daily_reading",
];
const CONSENTS: readonly ConsentStatus[] = [
  "none",
  "pending",
  "confirmed",
  "revoked",
];

export function parseLearner(json: unknown): Learner {
  const j = obj(json);
  return {
    id: str(j.id),
    kind: str(j.kind),
    displayName: str(j.nickname),
    ageBand: oneOf(j.age_band, AGE_BANDS, "18_plus"),
    level: oneOf(j.level, LEVELS, "cannot_read"),
    goal: oneOf(j.goal, GOALS, "daily_reading"),
    childMode: j.child_mode === true,
    avatarKey: strOrNull(j.avatar_key),
  };
}

/**
 * The learner to use when none is chosen: the account's own (non-child)
 * profile, otherwise the first one. Mirrors Flutter's `pickActiveLearner`.
 */
export function pickDefaultLearner(
  learners: Learner[],
  preferredId?: string | null,
): Learner | null {
  if (learners.length === 0) return null;
  return (
    learners.find((l) => l.id === preferredId) ??
    learners.find((l) => l.kind !== "child") ??
    learners[0]
  );
}

/** Learners are ordered with the default learner first. */
export function parseMe(json: unknown): Me {
  const j = obj(json);
  const learners = objs(j.learners).map(parseLearner);
  const first = pickDefaultLearner(learners);
  const ordered = first
    ? [first, ...learners.filter((l) => l !== first)]
    : learners;
  const a = j.account;
  return {
    account: isObj(a)
      ? {
          id: str(a.id),
          role: str(a.role),
          displayName: strOrNull(a.display_name),
        }
      : null,
    learners: ordered,
    consent: oneOf(obj(j.consent).status, CONSENTS, "none"),
    email: strOrNull(j.email),
  };
}

export function parseReflection(json: unknown): Reflection {
  const j = obj(json);
  return { from: str(j.from), to: str(j.to) };
}

function parseProgressCount(j: Json, key: string): ProgressCount {
  return {
    key: int(j[key]),
    learning: int(j.learning),
    memorized: int(j.memorized),
    lastReviewedAt: strOrNull(j.last_reviewed_at),
  };
}

export function parseHifzSummary(json: unknown): HifzSummary {
  const j = obj(json);
  const chapters: Record<number, ProgressCount> = {};
  const juzs: Record<number, ProgressCount> = {};
  let memorized = 0;
  let learning = 0;
  for (const c of objs(j.chapters)) {
    const p = parseProgressCount(c, "chapter");
    chapters[p.key] = p;
    memorized += p.memorized;
    learning += p.learning;
  }
  for (const c of objs(j.juzs)) {
    const p = parseProgressCount(c, "juz");
    juzs[p.key] = p;
  }
  return { memorized, learning, chapters, juzs };
}

export function parseReadingStats(json: unknown): ReadingStats {
  const j = obj(json);
  return {
    ayatRead: int(j.ayat_read),
    points:
      typeof j.points === "number" && Number.isFinite(j.points)
        ? Math.trunc(j.points)
        : null,
    seconds: int(j.seconds),
    chapters: objs(j.chapters).map((c) => ({
      chapter: int(c.chapter),
      read: int(c.read),
      lastVerse: int(c.last_verse),
      lastDate: str(c.last_date),
    })),
  };
}

const STRENGTHS = ["firm", "steady", "revise"] as const;
const finite = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

export function parseHifzProfile(json: unknown): HifzProfile {
  const j = obj(json);
  const days: Record<string, number> = {};
  for (const d of objs(j.days))
    if (typeof d.date === "string" && finite(d.ayat))
      days[d.date] = Math.trunc(d.ayat);
  return {
    since: strOrNull(j.since),
    daysTotal: int(j.days_total),
    days,
    chapters: objs(j.chapters)
      .filter((c) => finite(c.chapter))
      .map((c) => ({
        chapter: int(c.chapter),
        strength: STRENGTHS.find((s) => s === c.strength) ?? null,
        memorized: int(c.memorized),
        learning: int(c.learning),
        lastReviewedAt: strOrNull(c.last_reviewed_at),
      })),
    milestones: objs(j.milestones)
      .filter((m) => typeof m.key === "string")
      .map((m) => ({
        key: str(m.key),
        earnedAt: strOrNull(m.earned_at),
        have: int(m.have),
        need: int(m.need),
      })),
  };
}
