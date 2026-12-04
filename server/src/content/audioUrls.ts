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

/**
 * Word-by-word files are named `CCC_VVV_PPP.mp3` by the word's own position. QF's `audio_url`
 * counts waqf signs as words, so after a pause mark it points at the next word's file or at a
 * file that does not exist (2:2:5 → 006). Rename the file from the word's `location` instead.
 */
export function wordAudioUrl(url: string, location: unknown): string {
  const m = typeof location === 'string' ? /^(\d{1,3}):(\d{1,3}):(\d{1,3})$/.exec(location) : null;
  if (!m) return url;
  const file = m
    .slice(1, 4)
    .map((n) => n.padStart(3, '0'))
    .join('_');
  const named = /\d{3}_\d{3}_\d{3}\.mp3$/;
  if (named.test(url)) return url.replace(named, `${file}.mp3`);
  // Some words come with no file name at all (36:52:7 → "https://verses.quran.com/").
  const origin = /^https?:\/\/[^/]+/.exec(url)?.[0];
  return origin ? `${origin}/wbw/${file}.mp3` : url;
}

type Json = unknown;

/** Returns a copy of `body` where every `audio_url` (words) and `url` inside `audio_files` is absolute. */
export function resolveAudioUrls(body: Json, base = QF_AUDIO_BASE_URL): Json {
  const walk = (node: Json, parentKey?: string): Json => {
    if (Array.isArray(node)) return node.map((n) => walk(n, parentKey));
    if (node && typeof node === 'object') {
      const out: Record<string, Json> = {};
      for (const [k, v] of Object.entries(node as Record<string, Json>)) {
        if (k === 'audio_url' && typeof v === 'string')
          out[k] = wordAudioUrl(absoluteAudioUrl(v, base), (node as Record<string, Json>).location);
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
