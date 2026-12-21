// Parent-side Quran Lock settings (GET/PUT /v1/learners/:id/quran-lock plus the
// override endpoints). The child device's own state/tamper calls live in
// features/quranLock/sync.ts.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';

export type TamperKind =
  | 'usage_access_revoked'
  | 'overlay_revoked'
  | 'service_stopped'
  | 'screen_time_revoked';
const TAMPER_KINDS: TamperKind[] = [
  'usage_access_revoked',
  'overlay_revoked',
  'service_stopped',
  'screen_time_revoked',
];

/** Firm = Apple's child permission (can't be removed in Settings); Soft = the phone owner's. */
export type LockStrength = 'firm' | 'soft';
export type LockPlatform = 'android' | 'ios';

/** 'HH:MM', 24-hour. */
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The server refuses a Lock Start Time after this: Screen Time needs a window before midnight. */
export const LATEST_LOCK_START = '23:00';
/** A well-formed 'HH:MM' that is later than the latest the server accepts. */
export const startTooLate = (t: string): boolean => TIME_RE.test(t) && t > LATEST_LOCK_START;

export interface LockApp {
  package: string;
  label: string;
}

export interface QuranLock {
  enabled: boolean;
  /** 'HH:MM' in the learner's portion timezone. */
  lockStartTime: string;
  allowlist: LockApp[];
  device: { id: string; label: string; platform: LockPlatform } | null;
  /** iPhone only: set by the Child Device when it turns the lock on; null until then. */
  iosStrength: LockStrength | null;
  lastCheckinAt: string | null;
  stale: boolean;
  overrideUntil: string | null;
  emailAlerts: boolean;
  /** The day's adhkar (morning or evening) must be done too before the lock opens. */
  requireAdhkar: boolean;
  goalReady: boolean;
  tamper: { id: string; type: TamperKind; at: string }[];
}

export interface QuranLockChanges {
  enabled?: boolean;
  lockStartTime?: string;
  allowlistAdd?: LockApp[];
  allowlistRemove?: string[];
  deviceId?: string;
  /** Sent by the Child Device only; the server answers 403 child_device_only to a Parent. */
  iosStrength?: LockStrength;
  emailAlerts?: boolean;
  requireAdhkar?: boolean;
  acknowledgedPolicy?: true;
  parentPin?: string;
}

export interface StartOverride {
  minutes: number;
  parentPin?: string;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Never throws: anything missing falls back to a switched-off lock. */
export function parseQuranLock(raw: unknown): QuranLock {
  const j: Json = isObj(raw) ? raw : {};
  const allowlist: LockApp[] = [];
  for (const a of list(j.allowlist)) {
    if (isObj(a) && typeof a.package === 'string' && typeof a.label === 'string') {
      allowlist.push({ package: a.package, label: a.label });
    }
  }
  const tamper: QuranLock['tamper'] = [];
  for (const t of list(j.tamper)) {
    if (
      isObj(t) &&
      typeof t.id === 'string' &&
      typeof t.at === 'string' &&
      TAMPER_KINDS.includes(t.type as TamperKind)
    ) {
      tamper.push({ id: t.id, type: t.type as TamperKind, at: t.at });
    }
  }
  const dev = j.device;
  return {
    enabled: j.enabled === true,
    lockStartTime: str(j.lockStartTime) ?? '16:00',
    allowlist,
    device:
      isObj(dev) && typeof dev.id === 'string'
        ? {
            id: dev.id,
            label: str(dev.label) ?? '',
            platform: dev.platform === 'ios' ? 'ios' : 'android',
          }
        : null,
    iosStrength: j.iosStrength === 'firm' || j.iosStrength === 'soft' ? j.iosStrength : null,
    lastCheckinAt: str(j.lastCheckinAt),
    stale: j.stale === true,
    overrideUntil: str(j.overrideUntil),
    emailAlerts: j.emailAlerts === true,
    requireAdhkar: j.requireAdhkar === true,
    goalReady: j.goalReady === true,
    tamper,
  };
}

const key = (learnerId: string | null) => ['quran-lock', learnerId] as const;
const path = (learnerId: string) => `/v1/learners/${learnerId}/quran-lock`;
const noLearner = () => new Error('No learner selected');

export function useQuranLock(learnerId: string | null) {
  return useQuery({
    queryKey: key(learnerId),
    enabled: !!learnerId,
    // Override and check-in times go stale on screen; ask again while the page is open.
    refetchInterval: 30_000,
    queryFn: async () => parseQuranLock(await api<unknown>(path(learnerId as string))),
  });
}

export function useUpdateQuranLock(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (changes: QuranLockChanges) => {
      if (!learnerId) throw noLearner();
      return parseQuranLock(await api<unknown>(path(learnerId), { method: 'PUT', body: changes }));
    },
    onSuccess: (view) => {
      qc.setQueryData(key(learnerId), view);
    },
  });
}

export function useStartOverride(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StartOverride) => {
      if (!learnerId) throw noLearner();
      return api<{ overrideUntil: string }>(`${path(learnerId)}/override`, {
        method: 'POST',
        body: input,
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key(learnerId) }),
  });
}

export function useEndOverride(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => {
      if (!learnerId) throw noLearner();
      return api<{ overrideUntil: null }>(`${path(learnerId)}/override`, { method: 'DELETE' });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key(learnerId) }),
  });
}

/**
 * Asks the server to check the Parent PIN, from a Child Device. Counts toward the same lock-out as
 * every other Parent PIN check; resolves on 204, throws the ApiError (wrong_pin, locked, 429) otherwise.
 */
export const verifyParentPin = (parentPin: string): Promise<void> =>
  api<void>('/v1/child/verify-pin', { method: 'POST', body: { parentPin } });
