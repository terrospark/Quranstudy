// Who owns this iPhone's self-lock, as a react-query shared by the screen's hook and the root
// sync. Kept apart from both so each can import it without importing the other.
import { useQuery } from '@tanstack/react-query';
import { isSelfLockAvailable } from '../../../native/quranSelfLock';
import { selfLockOwner } from './bridge';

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
