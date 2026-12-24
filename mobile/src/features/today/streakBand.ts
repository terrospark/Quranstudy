/** One link of the streak's woven band. `open` is today, not done yet; `ahead` is a day still to come. */
export type BandLink = 'done' | 'grace' | 'open' | 'ahead';

export const BAND_LINKS = 14;
const DAY_MS = 86_400_000;
/** The server's rule (`GRACE_COOLDOWN_DAYS`): completed days needed between two forgiven ones. */
const GRACE_COOLDOWN = 7;

/** The running streak, and the days around it. */
export type StreakFacts = {
  /** Completed days in the running streak; a grace day is forgiven but never counted. */
  current: number;
  /** The latest day forgiven inside the running streak, `YYYY-MM-DD`, or null. */
  graceUsedOn: string | null;
  /** Days the history holds as not completed. The server names only the latest grace day; an earlier one is found here. */
  missed: readonly string[];
  /** The Learner's own today, `YYYY-MM-DD`, and whether its portion is done. */
  today: string;
  completed: boolean;
};

const daysBefore = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) - n * DAY_MS).toISOString().slice(0, 10);

/**
 * The running streak as links, oldest first, always `BAND_LINKS` long. It walks back from today until
 * the streak's days are all placed, so each link is its own date: a day the streak passed over was a
 * grace day. Only days the streak holds are drawn, never a missed one. Past fourteen the newest are kept.
 */
export function streakBand({ current, graceUsedOn, missed, today, completed }: StreakFacts): BandLink[] {
  const links: BandLink[] = completed ? [] : ['open'];
  let left = current;
  let sinceGrace = 0;
  for (let back = completed ? 0 : 1; left > 0 && links.length < BAND_LINKS; back += 1) {
    const date = daysBefore(today, back);
    // A day after the latest grace day was counted, whatever a history not yet refreshed says of it.
    const grace =
      graceUsedOn !== null && (date === graceUsedOn || (date < graceUsedOn && sinceGrace >= GRACE_COOLDOWN && missed.includes(date)));
    links.push(grace ? 'grace' : 'done');
    sinceGrace = grace ? 0 : sinceGrace + 1;
    if (!grace) left -= 1;
  }
  return [...links.reverse(), ...Array.from({ length: BAND_LINKS - links.length }, (): BandLink => 'ahead')];
}
