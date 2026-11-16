import { queryClient } from '../api/queryClient';
import { recitationQuery } from '../api/recitationQuery';
import type { AyahAudio } from '../api/types';
import { useReaderSettings } from '../features/reader/readerSettings';

/**
 * The reciter's own recording of the basmala, which the Quran.com audio set stores as the
 * first ayah of Al-Fatihah. Null for Al-Fatihah and At-Tawbah, and when it cannot be fetched.
 */
const key = () => recitationQuery(useReaderSettings.getState().reciterId, 1);

/** The basmala URL if it is already known (null: none applies), or undefined if it must be fetched. */
export function bismillahCached(chapter: number): string | null | undefined {
  if (chapter === 1 || chapter === 9) return null;
  const first = queryClient.getQueryData<AyahAudio[]>(key().queryKey);
  return first ? (first[0]?.url ?? null) : undefined;
}

export async function bismillahFor(chapter: number): Promise<string | null> {
  if (chapter === 1 || chapter === 9) return null;
  try {
    const first = await queryClient.fetchQuery(key());
    return first[0]?.url ?? null;
  } catch {
    return null;
  }
}
