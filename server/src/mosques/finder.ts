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

/** Who has to be named beside the list, besides OpenStreetMap. */
export type MosqueCredit = 'geoapify' | null;

export interface MosqueList {
  mosques: Mosque[];
  credit: MosqueCredit;
}

export interface MosqueFinder {
  /**
   * `begin` is called before a map service is asked, not for an area already saved. It may throw to
   * refuse; what it returns is called when that search is over.
   */
  near(lat: number, lon: number, begin?: () => () => void): Promise<MosqueList>;
}

/** A service that searches the map. It fails with "status 504" or another reason without a place. */
export interface MosqueSource {
  name: string;
  credit: MosqueCredit;
  /** How long one search may take; REQUEST_TIMEOUT_MS when absent. */
  timeoutMs?: number;
  search(lat: number, lon: number, km: number, signal: AbortSignal): Promise<Mosque[]>;
}

interface Options {
  /** Asked in this order. */
  sources: MosqueSource[];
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
 * Mosques from OpenStreetMap, through the services given. Each is asked about the middle of a
 * 0.1 degree square (about 11 km), never about the place a Learner sent, and the answer is kept
 * so that most searches ask nobody.
 */
export function createMosqueFinder(options: Options): MosqueFinder {
  const now = options.now ?? Date.now;
  const saved = new LRUCache<string, MosqueList & { at: number }>({
    maxSize: 100_000,
    sizeCalculation: (entry) => entry.mosques.length + 1,
  });
  // Kept by the caller's clock, so a list nobody asks for again also goes. The last hour is given up
  // so that none is ever held past 30 days between two sweeps.
  setInterval(() => {
    for (const [key, entry] of [...saved.entries()])
      if (now() - entry.at >= STALE_MS - HOUR) saved.delete(key);
  }, HOUR).unref();
  const underWay = new Map<string, Promise<MosqueList>>();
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

  async function ask(lat: number, lon: number, km: number): Promise<MosqueList> {
    for (const source of options.sources) {
      // The wide search is heavy and may fail where the usual one works, so each rests by itself.
      const rest = `${km} ${source.name}`;
      if ((restUntil.get(rest) ?? 0) > now()) continue;
      try {
        const signal = AbortSignal.timeout(source.timeoutMs ?? REQUEST_TIMEOUT_MS);
        return { mosques: await source.search(lat, lon, km, signal), credit: source.credit };
      } catch (e) {
        restUntil.set(rest, now() + REST_MS);
        const reason =
          e instanceof Error ? (/^status \d+$/.test(e.message) ? e.message : e.name) : '';
        options.onFailure?.(`${source.name}: ${reason || 'failed'}`);
      }
    }
    throw new MosquesUnavailable('no map server answered');
  }

  async function around(
    lat: number,
    lon: number,
    km: number,
    begin?: () => () => void,
  ): Promise<MosqueList> {
    const key = `${lat},${lon},${km}`;
    const entry = saved.get(key);
    const age = entry ? now() - entry.at : Infinity;
    if (entry && age < FRESH_MS) return entry;
    try {
      let search = underWay.get(key);
      if (!search) {
        const over = begin?.();
        search = inTurn(() => ask(lat, lon, km))
          .then((list) => {
            saved.set(key, { at: now(), ...list });
            return list;
          })
          .finally(() => {
            underWay.delete(key);
            over?.();
          });
        underWay.set(key, search);
      }
      return await search;
    } catch (e) {
      if (entry && age < STALE_MS) return entry;
      throw e;
    }
  }

  return {
    async near(lat, lon, begin) {
      const cellLat = Number(lat.toFixed(1));
      const cellLon = Number(lon.toFixed(1));
      const from = ({ mosques, credit }: MosqueList) => ({
        mosques: nearest(mosques, lat, lon),
        credit,
      });
      const close = from(await around(cellLat, cellLon, NEAR_KM, begin));
      const first = close.mosques[0];
      if (first && distanceKm(lat, lon, first.lat, first.lon) <= COMPLETE_KM) return close;
      try {
        return from(await around(cellLat, cellLon, FAR_KM, begin));
      } catch (e) {
        // There may be a nearer one just outside, but these are real and within reach.
        if (first) return close;
        throw e;
      }
    },
  };
}
