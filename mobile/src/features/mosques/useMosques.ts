import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { roughly, type Point } from './geo';

export interface Mosque {
  id: string;
  name: string | null;
  address: string | null;
  lat: number;
  lon: number;
}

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
    placeholderData: keepPreviousData,
    // The server may have to ask the map twice, at up to 12 s each.
    queryFn: async ({ signal }) =>
      (await api<{ mosques: Mosque[] }>('/v1/mosques/nearby', { method: 'POST', body: { lat, lon }, signal, anonymous: true, timeoutMs: 30_000 })).mosques,
  });
}
