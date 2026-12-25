import type { Mosque, MosqueSource } from './finder.js';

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

/** One Overpass server, which searches OpenStreetMap itself. */
export function overpassSource(options: {
  url: string;
  userAgent: string;
  fetch?: typeof fetch;
}): MosqueSource {
  return {
    name: new URL(options.url).host,
    credit: null,
    async search(lat, lon, km, signal) {
      const query =
        `[out:json][timeout:10];nwr["amenity"="place_of_worship"]["religion"="muslim"]` +
        `(around:${km * 1000},${lat},${lon});out center;`;
      const response = await (options.fetch ?? fetch)(options.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
          'user-agent': options.userAgent,
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal,
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const body = (await response.json()) as { elements?: unknown; remark?: unknown };
      // Overpass reports running out of time or memory with a 200, a remark and half an answer.
      if (body.remark) throw new Error('incomplete answer');
      if (!Array.isArray(body.elements)) throw new Error('unexpected answer');
      return body.elements.map(readElement).filter((m) => m !== null);
    },
  };
}
