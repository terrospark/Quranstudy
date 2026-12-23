/**
 * Browser-only QCF page font loading (qcfFont.ts calls it only when Platform.OS === 'web').
 *
 * Fonts still come only from Quran Foundation's CDN; nothing is self-hosted. The browser's HTTP
 * cache would keep them for QF's ~296-day max-age, past Jariya's 7-day rule, so the fetch uses
 * `cache: 'no-store'` and the bytes are kept in our own Cache Storage entry, stamped with the time
 * saved and dropped once 7 days old. The font is registered from the bytes (FontFace), so no
 * blob: or extra font URL is needed in the page's Content Security Policy.
 */

export const QCF_WEB_CACHE = 'jariya-qcf-v2';
const SAVED_AT = 'x-jariya-saved-at';
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

type ConnectionInfo = { saveData?: boolean; effectiveType?: string };

/** True when the person asked to save data, or the connection is 3G or slower: fetch only what is on screen. */
export function saveDataOrSlow(): boolean {
  const nav = (typeof navigator === 'undefined' ? undefined : navigator) as
    | (Navigator & { connection?: ConnectionInfo })
    | undefined;
  const c = nav?.connection;
  if (!c) return false;
  return c.saveData === true || ['slow-2g', '2g', '3g'].includes(c.effectiveType ?? '');
}

function cacheStorage(): CacheStorage | null {
  try {
    return typeof caches === 'undefined' ? null : caches; // only on https and localhost
  } catch {
    return null;
  }
}

const fresh = (res: Response, now: number) => {
  const saved = Number(res.headers.get(SAVED_AT) ?? 0);
  return saved > 0 && now - saved < TTL_MS;
};

let swept = false;

/** Removes every saved font older than 7 days. Runs once per page load. */
export async function sweepExpiredQcfFonts(now = Date.now()): Promise<void> {
  const cs = cacheStorage();
  if (!cs || swept) return;
  swept = true;
  try {
    const cache = await cs.open(QCF_WEB_CACHE);
    for (const req of await cache.keys()) {
      const res = await cache.match(req);
      if (!res || !fresh(res, now)) await cache.delete(req);
    }
  } catch {
    // storage unavailable or full: nothing to sweep
  }
}

type EarlyFont = { url: string; bytes: Promise<ArrayBuffer | null> };

/** The open page's font when public/boot.js already started it: its bytes once, or null to fetch as usual. */
async function takeEarlyFont(url: string): Promise<ArrayBuffer | null> {
  const holder = globalThis as { jariyaPageFont?: EarlyFont };
  const early = holder.jariyaPageFont;
  if (early?.url !== url) return null;
  delete holder.jariyaPageFont;
  return early.bytes;
}

/** The font's bytes: from our 7-day cache when fresh, else from QF without touching the HTTP cache. */
export async function qcfFontBytes(url: string, now = Date.now()): Promise<ArrayBuffer> {
  void sweepExpiredQcfFonts(now);
  const cs = cacheStorage();
  let cache: Cache | null = null;
  try {
    cache = cs ? await cs.open(QCF_WEB_CACHE) : null;
    const hit = cache ? await cache.match(url) : undefined;
    if (hit && fresh(hit, now)) return await hit.arrayBuffer();
    if (hit) await cache?.delete(url);
  } catch {
    cache = null;
  }
  let bytes = await takeEarlyFont(url);
  if (!bytes) {
    const res = await fetch(url, { cache: 'no-store', mode: 'cors', credentials: 'omit' });
    if (!res.ok) throw new Error(`QCF font HTTP ${res.status}`);
    bytes = await res.arrayBuffer();
  }
  if (cache) {
    try {
      await cache.put(
        url,
        new Response(bytes.slice(0), {
          headers: { 'content-type': 'font/ttf', [SAVED_AT]: String(now) },
        }),
      );
    } catch {
      // quota or private mode: the font still shows, it just is not kept
    }
  }
  return bytes;
}

/** Registers `family` from the font's bytes. Resolves once the browser can draw with it. */
export async function loadQcfFontOnWeb(family: string, url: string): Promise<void> {
  const bytes = await qcfFontBytes(url);
  const face = new FontFace(family, bytes);
  await face.load();
  document.fonts.add(face);
}
