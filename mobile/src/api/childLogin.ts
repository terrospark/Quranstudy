import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';

export {
  PIN_RE,
  SIGN_IN_NAME_MAX,
  isEmail,
  isGuessablePin,
  isSignInName,
  pairingLink,
  tidySignInName,
  tokenFromPairingLink,
} from './childLink';

export interface ChildDevice {
  id: string;
  label: string;
  createdAt: string;
  lastSeenAt: string | null;
}

export interface Pairing {
  token: string;
  expiresAt: string;
}

const keys = {
  login: (id: string) => ['child-login', id] as const,
  devices: (id: string) => ['child-devices', id] as const,
  parentPin: ['parent-pin'] as const,
};

export const useChildLogin = (learnerId: string) =>
  useQuery({
    queryKey: keys.login(learnerId),
    queryFn: () => api<{ username: string | null }>(`/v1/learners/${learnerId}/login`),
  });

export function useSetChildLogin(learnerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { username: string; pin: string }) =>
      api<{ username: string }>(`/v1/learners/${learnerId}/login`, { method: 'PUT', body: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.login(learnerId) }),
  });
}

export const useCreatePairing = (learnerId: string) =>
  useMutation({
    mutationFn: () => api<Pairing>(`/v1/learners/${learnerId}/pairings`, { method: 'POST', body: {} }),
  });

export const useChildDevices = (learnerId: string) =>
  useQuery({
    queryKey: keys.devices(learnerId),
    queryFn: async () => (await api<{ devices: ChildDevice[] }>(`/v1/learners/${learnerId}/devices`)).devices,
    refetchInterval: 15_000,
  });

export function useRevokeDevice(learnerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (deviceId: string) => api<void>(`/v1/devices/${deviceId}`, { method: 'DELETE' }),
    onSuccess: () => {
      // Signing a phone out also turns its Quran Lock off, so the lock page has to look again.
      void qc.invalidateQueries({ queryKey: ['quran-lock', learnerId] });
      return qc.invalidateQueries({ queryKey: keys.devices(learnerId) });
    },
  });
}

export const useParentPinSet = () =>
  useQuery({ queryKey: keys.parentPin, queryFn: () => api<{ set: boolean }>('/v1/me/parent-pin') });

export function useSetParentPin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pin: string) => api<{ set: boolean }>('/v1/me/parent-pin', { method: 'PUT', body: { pin } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.parentPin }),
  });
}
