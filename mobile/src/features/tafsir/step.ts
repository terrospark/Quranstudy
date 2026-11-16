const parts = (key: string) => key.split(':').map(Number) as [number, number];

/**
 * The ayah after the passage's covered range, or null at the end of the Quran.
 * `versesIn(chapter)` gives a surah's ayah count, or undefined when not known yet.
 */
export function nextAyah(covers: string[], versesIn: (chapter: number) => number | undefined): string | null {
  const last = covers[covers.length - 1];
  if (!last) return null;
  const [c, v] = parts(last);
  const count = versesIn(c);
  if (count === undefined || v < count) return `${c}:${v + 1}`;
  return c < 114 ? `${c + 1}:1` : null;
}

/** The ayah before the covered range, or null at 1:1 (or when the surah's length is not known). */
export function prevAyah(covers: string[], versesIn: (chapter: number) => number | undefined): string | null {
  const first = covers[0];
  if (!first) return null;
  const [c, v] = parts(first);
  if (v > 1) return `${c}:${v - 1}`;
  if (c <= 1) return null;
  const count = versesIn(c - 1);
  return count ? `${c - 1}:${count}` : null;
}
