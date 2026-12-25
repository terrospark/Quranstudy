import { distanceKm, type Mosque, type MosqueSource } from './finder.js';

const URL_PLACES = 'https://api.geoapify.com/v2/places';
/**
 * Geoapify takes about 30 ms for each place it gives, and far longer to look through a whole big
 * city, so places are asked for in small pages. It counts about one credit for every 20 places.
 */
const PAGE = 100;
const PLACES_A_CREDIT = 20;
const PAGE_CREDITS = PAGE / PLACES_A_CREDIT;
/** The free plan has 3,000 a day. The rest is left for a restart, which begins the count again. */
const CREDITS_A_DAY = 2_500;
const DAY = 24 * 60 * 60 * 1000;
/** The free plan allows five requests a second. */
const SIDE_BY_SIDE = 5;
const MOST_PAGES = 1 + 5 * SIDE_BY_SIDE;
/** Paris took 15 s when measured. The app waits 30 s, which leaves time for the next map server. */
const TIMEOUT_MS = 18_000;
/**
 * Places come nearest to the middle of the square first. Its corner is under 8 km away, so once
 * they reach this far, everyone in the square has all the mosques close to them.
 */
const ENOUGH_KM = 10;

const creditsFor = (places: number) =>
  Math.min(PAGE_CREDITS, Math.max(1, Math.ceil(places / PLACES_A_CREDIT)));

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

function readFeature(raw: unknown): Mosque | null {
  const p = (raw as { properties?: Record<string, unknown> } | null)?.properties;
  if (!p || typeof p.lat !== 'number' || typeof p.lon !== 'number') return null;
  const street = text(p.street);
  const address = [
    street ? [text(p.housenumber), street].filter(Boolean).join(' ') : null,
    text(p.city),
  ].filter(Boolean);
  return {
    id: text(p.place_id) ?? `${p.lat},${p.lon}`,
    name: text(p.name),
    address: address.length > 0 ? address.join(', ') : null,
    lat: p.lat,
    lon: p.lon,
  };
}

/** Named, so that the log says why the next map server was asked. */
class DailyCreditsUsed extends Error {
  override name = 'DailyCreditsUsed';
}

/** Geoapify's Places search, which reads OpenStreetMap. The key goes in a header, never in the URL. */
export function geoapifySource(options: {
  key: string;
  fetch?: typeof fetch;
  now?: () => number;
}): MosqueSource {
  const now = options.now ?? Date.now;
  let day = 0;
  let used = 0;

  /** Counts a full page before it is asked for, so pages side by side cannot pass the limit. */
  function spend(): void {
    const today = Math.floor(now() / DAY);
    if (today !== day) {
      day = today;
      used = 0;
    }
    if (used + PAGE_CREDITS > CREDITS_A_DAY) throw new DailyCreditsUsed();
    used += PAGE_CREDITS;
  }

  return {
    name: 'api.geoapify.com',
    credit: 'geoapify',
    timeoutMs: TIMEOUT_MS,
    async search(lat, lon, km, signal) {
      const done = new AbortController();
      const either = AbortSignal.any([signal, done.signal]);

      async function page(index: number): Promise<{ mosques: Mosque[]; full: boolean }> {
        spend();
        const response = await (options.fetch ?? fetch)(URL_PLACES, {
          method: 'POST',
          // The key must never follow a redirect to another address.
          redirect: 'error',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json',
            'x-api-key': options.key,
          },
          body: JSON.stringify({
            categories: ['religion.place_of_worship.islam'],
            filter: { type: 'circle', lon, lat, radius: km * 1000 },
            bias: { type: 'proximity', lon, lat },
            limit: PAGE,
            offset: index * PAGE,
          }),
          signal: either,
        });
        if (!response.ok) throw new Error(`status ${response.status}`);
        const body = (await response.json()) as { features?: unknown };
        if (!Array.isArray(body.features)) throw new Error('unexpected answer');
        used -= PAGE_CREDITS - creditsFor(body.features.length);
        return {
          mosques: body.features.map(readFeature).filter((m) => m !== null),
          full: body.features.length >= PAGE,
        };
      }

      const found: Mosque[] = [];
      try {
        // Most places need only the first page. A crowded city gets the rest a few at a time.
        for (let next = 0; next < MOST_PAGES;) {
          const count = next === 0 ? 1 : SIDE_BY_SIDE;
          const pages = Array.from({ length: count }, (_, i) => page(next + i));
          // One that is no longer needed may still fail.
          for (const p of pages) p.catch(() => undefined);
          for (const p of pages) {
            const { mosques, full } = await p;
            found.push(...mosques);
            const last = mosques.at(-1);
            if (!full || (last && distanceKm(lat, lon, last.lat, last.lon) >= ENOUGH_KM))
              return found;
          }
          next += count;
        }
        return found;
      } finally {
        done.abort();
      }
    },
  };
}
