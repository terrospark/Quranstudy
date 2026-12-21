import { z } from 'zod';
import { MAX_OVERRIDE_MINUTES } from './state.js';

export const MAX_ALLOWLIST = 30;

export interface AllowlistEntry {
  package: string;
  label: string;
}

const PACKAGE_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

export const allowlistEntry = z
  .object({
    package: z.string().max(255).regex(PACKAGE_RE, 'Not a valid Android package id'),
    label: z.string().trim().min(1).max(40),
  })
  .strict();

/** Wall-clock 'HH:MM' (hour 0-23, minute 0-59); computeLockState throws on anything else. */
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Type the time like 16:00');

/** The latest Lock Start Time: Screen Time needs a 15-minute window before midnight, so a later start never engages. */
export const LATEST_LOCK_START = '23:00';

const lockStartTime = hhmm.refine((t) => t <= LATEST_LOCK_START, {
  message: `The Lock Start Time can be ${LATEST_LOCK_START} at the latest`,
});

export const putBody = z
  .object({
    enabled: z.boolean(),
    lockStartTime,
    allowlistAdd: z.array(allowlistEntry).max(MAX_ALLOWLIST),
    allowlistRemove: z.array(z.string().max(255)).max(MAX_ALLOWLIST),
    deviceId: z.string().uuid(),
    emailAlerts: z.boolean(),
    requireAdhkar: z.boolean(),
    iosStrength: z.enum(['firm', 'soft']),
    acknowledgedPolicy: z.literal(true),
    parentPin: z.string().regex(/^\d{6}$/, 'The PIN must be 6 digits'),
  })
  .partial()
  .strict();
export type PutBody = z.infer<typeof putBody>;

export const overrideBody = z
  .object({
    minutes: z.number().int().min(1).max(MAX_OVERRIDE_MINUTES),
    parentPin: z
      .string()
      .regex(/^\d{6}$/, 'The PIN must be 6 digits')
      .optional(),
  })
  .strict();

/**
 * Applies removals, then additions (an added package replaces the label of an existing one), and
 * refuses a result longer than MAX_ALLOWLIST. Does not mutate its inputs.
 */
export function mergeAllowlist(
  current: readonly AllowlistEntry[],
  add: readonly AllowlistEntry[],
  remove: readonly string[],
): { ok: true; list: AllowlistEntry[] } | { ok: false; error: 'allowlist_full' } {
  const gone = new Set(remove);
  const byPackage = new Map<string, AllowlistEntry>();
  for (const e of current) if (!gone.has(e.package)) byPackage.set(e.package, e);
  for (const e of add) byPackage.set(e.package, { package: e.package, label: e.label });
  const list = [...byPackage.values()];
  if (list.length > MAX_ALLOWLIST) return { ok: false, error: 'allowlist_full' };
  return { ok: true, list };
}

/** Postgres `time` comes back as 'HH:MM:SS'; the API speaks 'HH:MM'. */
export const normaliseTime = (t: string): string => t.slice(0, 5);
