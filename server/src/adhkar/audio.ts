import { ADHKAR_AUDIO_IDS } from './audioIds.js';

/**
 * Where the recordings of Ḥiṣn al-Muslim are, one file per dhikr: `<baseUrl>/<id>.mp3`, `id` being
 * the dhikr's hisnmuslim.com id (the app's `HisnItem.id`). `baseUrl` is null, and `ids` empty,
 * when no copy of the recordings is known: the app then shows no play button at all.
 */
export interface AdhkarAudioManifest {
  baseUrl: string | null;
  ids: number[];
}

export function adhkarAudioManifest(
  baseUrl: string | null | undefined,
  ids: readonly number[] = ADHKAR_AUDIO_IDS,
): AdhkarAudioManifest {
  const base = baseUrl?.replace(/\/+$/, '') ?? '';
  return base === '' ? { baseUrl: null, ids: [] } : { baseUrl: base, ids: [...ids] };
}

/** The public Supabase Storage bucket holding the foundation's copy of the recordings. */
export const ADHKAR_AUDIO_BUCKET = 'adhkar-audio';

/**
 * Where the recordings are: `ADHKAR_AUDIO_BASE_URL` when set, else the `adhkar-audio` bucket of the
 * project's own Supabase (https only), else nowhere.
 */
export function adhkarAudioBaseUrl(config: {
  ADHKAR_AUDIO_BASE_URL?: string | undefined;
  SUPABASE_URL?: string | undefined;
}): string | null {
  if (config.ADHKAR_AUDIO_BASE_URL) return config.ADHKAR_AUDIO_BASE_URL;
  const supabase = config.SUPABASE_URL?.replace(/\/+$/, '');
  if (!supabase?.startsWith('https://')) return null;
  return `${supabase}/storage/v1/object/public/${ADHKAR_AUDIO_BUCKET}`;
}
