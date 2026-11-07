/**
 * Audio files in Content API responses may carry relative URLs. The official @quranjs/api SDK
 * (v3.17.2) resolves them against this host; we do the same so the app gets playable URLs.
 *
 * Only URL fields are touched. Quran text and translations are never modified.
 */
export const QF_AUDIO_BASE_URL = 'https://verses.quran.com';

export function absoluteAudioUrl(url: string, base = QF_AUDIO_BASE_URL): string {
  if (/^https?:\/\//.test(url)) return url;
  if (url.startsWith('//')) return `https:${url}`;
  return `${base}/${url.replace(/^\/+/, '')}`;
}

type Json = unknown;

/** Returns a copy of `body` where every `audio_url` (words) and `url` inside `audio_files` is absolute. */
export function resolveAudioUrls(body: Json, base = QF_AUDIO_BASE_URL): Json {
  const walk = (node: Json, parentKey?: string): Json => {
    if (Array.isArray(node)) return node.map((n) => walk(n, parentKey));
    if (node && typeof node === 'object') {
      const out: Record<string, Json> = {};
      for (const [k, v] of Object.entries(node as Record<string, Json>)) {
        if (k === 'audio_url' && typeof v === 'string') out[k] = absoluteAudioUrl(v, base);
        else if (k === 'url' && typeof v === 'string' && parentKey === 'audio_files')
          out[k] = absoluteAudioUrl(v, base);
        else if (k === 'audio' && v && typeof v === 'object' && 'url' in v) {
          const a = v as Record<string, Json>;
          out[k] = { ...a, url: typeof a.url === 'string' ? absoluteAudioUrl(a.url, base) : a.url };
        } else out[k] = walk(v, k);
      }
      return out;
    }
    return node;
  };
  return walk(body);
}
