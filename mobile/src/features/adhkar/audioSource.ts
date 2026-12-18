import { api } from '../../api/client';
import { cleanAudio, useAdhkar, type AdhkarAudio } from '../../state/adhkar';

/** The recordings list changes rarely: asked again at most this often. */
export const AUDIO_CHECK_MS = 60 * 60 * 1000;

/** The server's answer (`{ base_url, ids }`) as the store keeps it; null when it offers none. */
export function parseAdhkarAudio(json: unknown): AdhkarAudio | null {
  if (typeof json !== 'object' || json === null) return null;
  const j = json as Record<string, unknown>;
  return cleanAudio({ baseUrl: j.base_url, ids: j.ids });
}

/** The recording of a dhikr, or null when it has none. */
export function dhikrAudioUrl(audio: AdhkarAudio | null, id: number): string | null {
  return audio && audio.ids.includes(id) ? `${audio.baseUrl}/${id}.mp3` : null;
}

let inflight: Promise<void> | null = null;

/**
 * Asks the server where the recordings are, at most once an hour. Offline or on any failure the
 * list already kept stays as it is, so the play button keeps working for files already saved.
 */
export function refreshAdhkarAudio(now = Date.now()): Promise<void> {
  if (inflight) return inflight;
  const { audioCheckedAt } = useAdhkar.getState();
  if (audioCheckedAt > 0 && now - audioCheckedAt < AUDIO_CHECK_MS && now >= audioCheckedAt) return Promise.resolve();
  inflight = api('/v1/adhkar/audio')
    .then((json) => useAdhkar.getState().setAudio(parseAdhkarAudio(json), now))
    .catch(() => undefined)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
