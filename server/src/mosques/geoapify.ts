import { distanceKm, type Mosque, type MosqueSource } from './finder.js';

const URL_PLACES = 'https://api.geoapify.com/v2/places';
/** The most one request gives. Geoapify counts about one credit for every 20 places. */
const PAGE = 500;
const MOST_PAGES = 6;
/**
 * Places come nearest to the middle of the square first. Its corner is under 8 km away, so once
 * they reach this far, everyone in the square has all the mosques close to them.
 */
const ENOUGH_KM = 10;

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

/** Geoapify's Places search, which reads OpenStreetMap. The key goes in a header, never in the URL. */
export function geoapifySource(options: { key: string; fetch?: typeof fetch }): MosqueSource {
  return {
    name: 'api.geoapify.com',
    credit: 'geoapify',
    async search(lat, lon, km, signal) {
      const found: Mosque[] = [];
      for (let page = 0; page < MOST_PAGES; page += 1) {
        const response = await (options.fetch ?? fetch)(URL_PLACES, {
          method: 'POST',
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
            offset: page * PAGE,
          }),
          signal,
        });
        if (!response.ok) throw new Error(`status ${response.status}`);
        const body = (await response.json()) as { features?: unknown };
        if (!Array.isArray(body.features)) throw new Error('unexpected answer');
        found.push(...body.features.map(readFeature).filter((m) => m !== null));
        const last = found.at(-1);
        if (body.features.length < PAGE) break;
        if (last && distanceKm(lat, lon, last.lat, last.lon) >= ENOUGH_KM) break;
      }
      return found;
    },
  };
}
