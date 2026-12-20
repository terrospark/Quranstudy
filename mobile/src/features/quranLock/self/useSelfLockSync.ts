import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dateInTimeZone } from '../../../api/dates';
import { useDailyPortion } from '../../../api/queries';
import { useIsChildDevice } from '../../../state/childDevice';
import { isSelfLockAvailable } from '../../../native/quranSelfLock';
import { disableSelfLock, markSelfLockDone, selfLockOwner, setSelfLockOwner } from './bridge';

export const SELF_LOCK_OWNER_QUERY = ['quran-self-lock', 'owner'] as const;

/** The Learner who owns this iPhone's self-lock, or null. */
export function useSelfLockOwner() {
  const available = isSelfLockAvailable();
  return useQuery({
    queryKey: SELF_LOCK_OWNER_QUERY,
    queryFn: selfLockOwner,
    enabled: available,
    staleTime: Infinity,
  });
}

/**
 * Keeps the iPhone self-lock in step with the owner's Daily Portion as the app fetches it: a
 * portion finished elsewhere (another device, the web) opens the apps when Jariya next opens, and
 * a removed Daily Portion turns the lock off, because there would be nothing to read.
 */
export function useSelfLockSync() {
  const qc = useQueryClient();
  const { data: savedOwner } = useSelfLockOwner();
  // One lock per phone: a Child Device runs the child lock, so the Self-lock stays out of it.
  const childDevice = useIsChildDevice();
  const owner = childDevice ? null : savedOwner;
  const { data } = useDailyPortion(owner ?? null);
  // A saved answer from an earlier day must not open today's lock: only today's completion counts.
  const isToday = data !== undefined && data.today.date === dateInTimeZone(data.settings?.timezone);
  const completed = isToday && data?.today.completed === true;
  const noPortion = data !== undefined && data.settings === null;

  useEffect(() => {
    if (!owner) return;
    if (noPortion) {
      void disableSelfLock()
        .then(() => setSelfLockOwner(null))
        .then(() => qc.invalidateQueries({ queryKey: SELF_LOCK_OWNER_QUERY }))
        .catch(() => {});
    } else if (completed) {
      void markSelfLockDone(owner).catch(() => {});
    }
  }, [owner, completed, noPortion, qc]);
}
