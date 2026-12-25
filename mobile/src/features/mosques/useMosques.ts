import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { distanceKm, roughly, type Point } from './geo';

export interface Mosque {
  id: string;
  name: string | null;
  address: string | null;
  lat: number;
  lon: number;
}

/** `credit`: the search service that has to be named beside the list, besides OpenStreetMap. */
export interface MosqueList {
  mosques: Mosque[];
  credit?: 'geoapify' | null;
}

/** A walk or a drive across town; past it the list on screen is another place's. */
const SAME_AREA_KM = 5;

/**
 * Mosques around a place. The server is told the place to about 1 km and not who is asking. The
 * answer stays in memory only: 'mosques' is not one of the queries saved on the phone.
 */
export function useMosques(point: Point | null) {
  const lat = point ? roughly(point.latitude) : null;
  const lon = point ? roughly(point.longitude) : null;
  return useQuery({
    queryKey: ['mosques', lat, lon],
    enabled: lat !== null && lon !== null,
    staleTime: 60 * 60 * 1000,
    retry: false,
    // A short walk asks again under a new key: the list stays up meanwhile, measured from the new place.
    placeholderData: (list: MosqueList | undefined, query) => {
      const [, wasLat, wasLon] = (query?.queryKey ?? []) as [string?, number?, number?];
      if (lat === null || lon === null || typeof wasLat !== 'number' || typeof wasLon !== 'number') return undefined;
      const moved = distanceKm({ latitude: wasLat, longitude: wasLon }, { latitude: lat, longitude: lon });
      return moved <= SAME_AREA_KM ? list : undefined;
    },
    // The server may have to ask the map twice, at up to 12 s each.
    queryFn: ({ signal }) =>
      api<MosqueList>('/v1/mosques/nearby', { method: 'POST', body: { lat, lon }, signal, anonymous: true, timeoutMs: 30_000 }),
  });
}
