import { isIPv6 } from 'node:net';
import { LRUCache } from 'lru-cache';

/** This address has started enough new searches for now. Carries no place. */
export class TooManySearches extends Error {}

const HOUR = 60 * 60 * 1000;
/** Areas already saved are not counted, so a Learner needs one or two of these in a week. */
const NEW_AN_HOUR = 10;
const UNDER_WAY = 3;

/** One home or phone is given a whole /64 of IPv6 addresses, so those count as one. */
function whole(address: string): string {
  if (!isIPv6(address) || address.includes('.')) return address;
  const [head = '', tail] = address.split('%')[0]!.toLowerCase().split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : 8 - start.length - end.length;
  return [...start, ...Array<string>(Math.max(0, gap)).fill('0'), ...end]
    .slice(0, 4)
    .map((part) => parseInt(part, 16).toString(16))
    .join(':');
}

/**
 * Keeps one address from using up the map service for everyone. It holds only how many searches
 * an address began, never where, and forgets it after an hour.
 */
export function createCallerLimit(now: () => number = Date.now) {
  const seen = new LRUCache<string, { since: number; begun: number; underWay: number }>({
    max: 10_000,
    ttl: HOUR,
  });
  return {
    /** Call before a new search; the function returned is called when that search is over. */
    begin(address: string): () => void {
      const key = whole(address);
      let caller = seen.get(key);
      if (!caller) {
        caller = { since: now(), begun: 0, underWay: 0 };
        seen.set(key, caller);
      } else if (now() - caller.since >= HOUR) {
        // The same record, so that searches still under way are taken off it when they end.
        caller.since = now();
        caller.begun = 0;
        seen.set(key, caller);
      }
      if (caller.begun >= NEW_AN_HOUR || caller.underWay >= UNDER_WAY)
        throw new TooManySearches('Too many searches, try again later');
      const mine = caller;
      mine.begun += 1;
      mine.underWay += 1;
      return () => {
        mine.underWay -= 1;
      };
    },
  };
}
