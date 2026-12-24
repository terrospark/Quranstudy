/**
 * What Jariya offers on a car's screen (ADR 0034): the surah to go on with, and the 114 surahs to
 * listen to. Only names and references: a car screen never shows Quran text. Nothing draws this yet;
 * the CarPlay screen needs Apple's audio entitlement first.
 */
export interface CarPlayable {
  /** Stable for one place in the Quran, e.g. "2" or "2:255". */
  id: string;
  chapter: number;
  /** Where to start; the start of the surah when null. */
  verseKey: string | null;
}

export interface CarRow extends CarPlayable {
  title: string;
}

export interface CarGroup {
  id: string;
  title: string;
  rows: CarRow[];
}

export interface CarBrowse {
  resume: CarRow | null;
  /** The surahs, folded into groups when the car allows fewer rows than there are surahs. */
  surahs: { rows: CarRow[] } | { groups: CarGroup[] };
}

export interface CarChapter {
  id: number;
  name: string;
  ayahCount: number;
}

/** Reads a saved reader path (`/reader/2?verse=255`); null when it names no real ayah. */
export function placeFromReaderPath(path: string | null, chapters: readonly CarChapter[]): CarPlayable | null {
  const match = /^\/reader\/(\d{1,3})(?:\?(?:.*&)?verse=(\d{1,3})(?:&.*)?)?$/.exec(path ?? '');
  if (!match) return null;
  const chapter = chapters.find((c) => c.id === Number(match[1]));
  if (!chapter) return null;
  if (match[2] === undefined) return { id: `${chapter.id}`, chapter: chapter.id, verseKey: null };
  const verse = Number(match[2]);
  if (verse < 1 || verse > chapter.ayahCount) return null;
  const verseKey = `${chapter.id}:${verse}`;
  return { id: verseKey, chapter: chapter.id, verseKey };
}

/**
 * `maxRows` is what the car reports it can show in one list (as few as 12 while driving), so a long
 * list is split into even groups rather than cut short.
 */
export function carBrowse(lastReaderPath: string | null, chapters: readonly CarChapter[], maxRows: number): CarBrowse {
  const place = placeFromReaderPath(lastReaderPath, chapters);
  const name = place && chapters.find((c) => c.id === place.chapter)?.name;
  const resume = place && name ? { ...place, title: place.verseKey ? `${name} ${place.verseKey}` : name } : null;
  const rows = chapters.map((c): CarRow => ({
    id: `${c.id}`, chapter: c.id, verseKey: null, title: `${c.id}. ${c.name}`,
  }));
  const limit = Math.max(1, Math.floor(maxRows));
  if (rows.length <= limit) return { resume, surahs: { rows } };
  const size = Math.max(limit, Math.ceil(rows.length / limit));
  const groups: CarGroup[] = [];
  for (let at = 0; at < rows.length; at += size) {
    const part = rows.slice(at, at + size);
    const id = `${part[0].chapter}-${part[part.length - 1].chapter}`;
    groups.push({ id, title: id.replace('-', '–'), rows: part });
  }
  return { resume, surahs: { groups } };
}
