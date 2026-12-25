import { LRUCache } from 'lru-cache';

/** A mosque as OpenStreetMap has it. Nothing is made up: no name on the map means `null`. */
export interface Mosque {
  id: string;
  name: string | null;
  address: string | null;
  lat: number;
  lon: number;
}

/** No map server answered and nothing usable was saved. Carries no place. */
export class MosquesUnavailable extends Error {}

export interface MosqueFinder {
  near(lat: number, lon: number): Promise<Mosque[]>;
}

interface Options {
  /** Overpass servers, asked in this order. */
  urls: string[];
  userAgent: string;
  fetch?: typeof fetch;
  now?: () => number;
  /** Never given a place: reasons only. */
  onFailure?: (reason: string) => void;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const FRESH_MS = 7 * DAY;
const STALE_MS = 30 * DAY;
const NEAR_KM = 20;
const FAR_KM = 60;
/**
 * A cell's corner is under 8 km from its middle, so a 20 km search from the middle is complete
 * for 12 km around anyone in the cell. Nearer than that, the nearest shown is really the nearest.
 */
const COMPLETE_KM = 12;
const MOST_SHOWN = 50;
const REQUEST_TIMEOUT_MS = 12_000;
/** A server that refused or failed is left alone for this long. */
const REST_MS = 60_000;
const AT_ONCE = 2;
const MOST_WAITING = 20;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const h =
    Math.sin(rad(bLat - aLat) / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLon - aLon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

function readElement(raw: unknown): Mosque | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const e = raw as Record<string, unknown>;
  const at = (e.type === 'node' ? e : e.center) as { lat?: unknown; lon?: unknown } | undefined;
  if (typeof at?.lat !== 'number' || typeof at.lon !== 'number') return null;
  const tags = (e.tags ?? {}) as Record<string, unknown>;
  const street = [text(tags['addr:housenumber']), text(tags['addr:street'])];
  const address = [
    street[1] ? street.filter(Boolean).join(' ') : null,
    text(tags['addr:city']),
  ].filter(Boolean);
  return {
    id: `${String(e.type)}/${String(e.id)}`,
    name: text(tags.name),
    address: address.length > 0 ? address.join(', ') : null,
    lat: at.lat,
    lon: at.lon,
  };
}

/** The same mosque is often drawn twice: once as a building and once as a point. */
function isSamePlace(a: Mosque, b: Mosque): boolean {
  const km = distanceKm(a.lat, a.lon, b.lat, b.lon);
  if (a.name && b.name) return a.name === b.name && km < 0.2;
  return km < 0.06;
}

function nearest(all: Mosque[], lat: number, lon: number): Mosque[] {
  const sorted = all
    .map((m) => ({ m, km: distanceKm(lat, lon, m.lat, m.lon) }))
    .sort((a, b) => a.km - b.km);
  const kept: Mosque[] = [];
  for (const { m } of sorted) {
    const double = kept.findIndex((k) => isSamePlace(k, m));
    if (double >= 0) {
      if (!kept[double]!.name && m.name) kept[double] = m;
    } else if (kept.length < MOST_SHOWN) {
      kept.push(m);
    } else {
      break;
    }
  }
  return kept;
}

/**
 * Mosques from OpenStreetMap through Overpass. The map server is asked about the middle of a
 * 0.1 degree square (about 11 km), never about the place a Learner sent, and the answer is kept
 * so that most searches ask nobody.
 */
export function createMosqueFinder(options: Options): MosqueFinder {
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const saved = new LRUCache<string, { at: number; mosques: Mosque[] }>({
    maxSize: 100_000,
    sizeCalculation: (entry) => entry.mosques.length + 1,
  });
  // Kept by the caller's clock, so a list nobody asks for again also goes. The last hour is given up
  // so that none is ever held past 30 days between two sweeps.
  setInterval(() => {
    for (const [key, entry] of [...saved.entries()])
      if (now() - entry.at >= STALE_MS - HOUR) saved.delete(key);
  }, HOUR).unref();
  const underWay = new Map<string, Promise<Mosque[]>>();
  const restUntil = new Map<string, number>();
  let running = 0;
  const waiting: (() => void)[] = [];

  async function inTurn<T>(work: () => Promise<T>): Promise<T> {
    if (running >= AT_ONCE) {
      if (waiting.length >= MOST_WAITING) throw new MosquesUnavailable('too many searches waiting');
      // The finished search hands over its place, so `running` does not change here.
      await new Promise<void>((resolve) => waiting.push(resolve));
    } else {
      running += 1;
    }
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running -= 1;
    }
  }

  async function askServer(url: string, query: string): Promise<Mosque[]> {
    const response = await doFetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
        'user-agent': options.userAgent,
      },
      body: new URLSearchParams({ data: query }).toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const body = (await response.json()) as { elements?: unknown; remark?: unknown };
    // Overpass reports running out of time or memory with a 200, a remark and half an answer.
    if (body.remark) throw new Error('incomplete answer');
    if (!Array.isArray(body.elements)) throw new Error('unexpected answer');
    return body.elements.map(readElement).filter((m) => m !== null);
  }

  async function ask(query: string, km: number): Promise<Mosque[]> {
    for (const url of options.urls) {
      // The wide search is heavy and may fail where the usual one works, so each rests by itself.
      const rest = `${km} ${url}`;
      if ((restUntil.get(rest) ?? 0) > now()) continue;
      try {
        return await askServer(url, query);
      } catch (e) {
        restUntil.set(rest, now() + REST_MS);
        const reason =
          e instanceof Error ? (/^status \d+$/.test(e.message) ? e.message : e.name) : '';
        options.onFailure?.(`${new URL(url).host}: ${reason || 'failed'}`);
      }
    }
    throw new MosquesUnavailable('no map server answered');
  }

  async function around(lat: number, lon: number, km: number): Promise<Mosque[]> {
    const key = `${lat},${lon},${km}`;
    const entry = saved.get(key);
    const age = entry ? now() - entry.at : Infinity;
    if (entry && age < FRESH_MS) return entry.mosques;
    let search = underWay.get(key);
    if (!search) {
      const query =
        `[out:json][timeout:10];nwr["amenity"="place_of_worship"]["religion"="muslim"]` +
        `(around:${km * 1000},${lat},${lon});out center;`;
      search = inTurn(() => ask(query, km))
        .then((mosques) => {
          saved.set(key, { at: now(), mosques });
          return mosques;
        })
        .finally(() => underWay.delete(key));
      underWay.set(key, search);
    }
    try {
      return await search;
    } catch (e) {
      if (entry && age < STALE_MS) return entry.mosques;
      throw e;
    }
  }

  return {
    async near(lat, lon) {
      const cellLat = Number(lat.toFixed(1));
      const cellLon = Number(lon.toFixed(1));
      const close = nearest(await around(cellLat, cellLon, NEAR_KM), lat, lon);
      const first = close[0];
      if (first && distanceKm(lat, lon, first.lat, first.lon) <= COMPLETE_KM) return close;
      try {
        return nearest(await around(cellLat, cellLon, FAR_KM), lat, lon);
      } catch (e) {
        // There may be a nearer one just outside, but these are real and within reach.
        if (first) return close;
        throw e;
      }
    },
  };
}
