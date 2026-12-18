import { ADHKAR_AUDIO_IDS } from './audioIds.js';

/**
 * Where the recordings of Ḥiṣn al-Muslim are, one file per dhikr: `<baseUrl>/<id>.mp3`, `id` being
 * the dhikr's hisnmuslim.com id (the app's `HisnItem.id`). `baseUrl` is null, and `ids` empty,
 * until the foundation's own copy of the recordings exists (`ADHKAR_AUDIO_BASE_URL`): the app then
 * shows no play button at all.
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
