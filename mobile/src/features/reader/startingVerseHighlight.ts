import { useEffect, useState } from 'react';

export const STARTING_VERSE_HIGHLIGHT_MS = 5_000;

/** Keeps a valid starting verse highlighted briefly, as in Quran.com Reading mode. */
export function useStartingVerseHighlight(verseKey: string | null) {
  const [expiredVerseKey, setExpiredVerseKey] = useState<string | null>(null);

  useEffect(() => {
    if (!verseKey || expiredVerseKey === verseKey) return undefined;
    const timeout = setTimeout(() => setExpiredVerseKey(verseKey), STARTING_VERSE_HIGHLIGHT_MS);
    return () => clearTimeout(timeout);
  }, [expiredVerseKey, verseKey]);

  return verseKey && expiredVerseKey !== verseKey ? verseKey : null;
}
