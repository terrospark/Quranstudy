/** Word timings for one ayah: [word position (1-based), startMs, endMs]. */
export type Segment = [number, number, number];

export interface AudioFile {
  verse_key: string;
  url: string;
  segments: Segment[];
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Upstream segments are either [index, position, start, end] or [position, start, end].
 * Returns valid [position, start, end] triples sorted by position; anything malformed is dropped.
 */
export function normaliseSegments(raw: unknown): Segment[] {
  if (!Array.isArray(raw)) return [];
  const out: Segment[] = [];
  for (const seg of raw) {
    if (!Array.isArray(seg) || (seg.length !== 3 && seg.length !== 4)) continue;
    const [position, start, end] = seg.length === 4 ? seg.slice(1) : seg;
    if (!isNum(position) || !isNum(start) || !isNum(end)) continue;
    if (position < 1 || start < 0 || start >= end) continue;
    out.push([position, start, end]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Converts a verses/by_chapter?audio=… response into the audio_files shape the app consumes. */
export function versesToAudioFiles(body: unknown): {
  audio_files: AudioFile[];
  pagination: unknown;
} {
  const b = (body ?? {}) as { verses?: unknown; pagination?: unknown };
  const audio_files: AudioFile[] = [];
  if (Array.isArray(b.verses)) {
    for (const v of b.verses as {
      verse_key?: unknown;
      audio?: { url?: unknown; segments?: unknown };
    }[]) {
      const url = v?.audio?.url;
      if (typeof v?.verse_key !== 'string' || typeof url !== 'string') continue;
      audio_files.push({
        verse_key: v.verse_key,
        url,
        segments: normaliseSegments(v.audio?.segments),
      });
    }
  }
  return { audio_files, pagination: b.pagination };
}
