/**
 * Days a rung waits before each steadying (ADR 0022, ADR 0029). The last wait repeats: a rung is
 * never finished with, it only comes back less and less often.
 */
export const STEADY_DAYS = [1, 3, 7, 21, 60, 120] as const;
