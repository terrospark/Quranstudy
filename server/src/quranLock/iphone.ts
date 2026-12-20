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
