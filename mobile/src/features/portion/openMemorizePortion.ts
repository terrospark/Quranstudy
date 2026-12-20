import type { DailyPortionState } from '../../api/types';
import { router } from '../../navigation/router';

/**
 * Opens today's memorize slice. One place so every entry (Today heroes, the chooser, /done)
 * goes the same way; for now it opens the Memorize tab's screen.
 */
export function openMemorizePortion(_state?: DailyPortionState | null): void {
  router.push('/memorize');
}
