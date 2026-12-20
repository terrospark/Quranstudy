import { z } from 'zod';

/** What kind of phone a Child Device is. An empty platform in the database means Android. */
export const PLATFORMS = ['android', 'ios'] as const;
export type Platform = (typeof PLATFORMS)[number];

/**
 * `?platform=` on the phone's state request. A missing or unknown value parses to `{}`: an old
 * or odd client must still get its answer.
 */
export const platformQuery = z
  .object({ platform: z.enum(PLATFORMS).optional().catch(undefined) })
  .transform((q) => (q.platform ? { platform: q.platform } : {}))
  .catch({}) as z.ZodType<{ platform?: Platform }>;

export type Strength = 'firm' | 'soft';

interface Refusal {
  status: number;
  code: string;
  message: string;
}

/**
 * Who may set an iPhone's strength: only the Child Device itself, during setup on the phone
 * (Screen Time's permission is given there, so a Parent cannot choose it from afar), and only an
 * iPhone has one.
 */
export function strengthGate(i: {
  isChildDevice: boolean;
  devicePlatform: Platform | null;
}): null | Refusal {
  if (!i.isChildDevice)
    return {
      status: 403,
      code: 'child_device_only',
      message: "The strength is chosen on the child's iPhone",
    };
  if (i.devicePlatform !== 'ios')
    return { status: 409, code: 'not_ios_device', message: 'Only an iPhone has a strength' };
  return null;
}

/**
 * The lock never goes "on" for an iPhone that was not set up on the phone itself: with no
 * strength recorded there is no Screen Time permission, so it would block nothing.
 */
export function enablingGate(i: {
  devicePlatform: Platform | null;
  strength: Strength | null;
}): null | (Refusal & { status: 409; code: 'setup_on_device_required' }) {
  if (i.devicePlatform === 'ios' && i.strength === null)
    return {
      status: 409,
      code: 'setup_on_device_required',
      message: "Set this up on your child's iPhone first",
    };
  return null;
}
