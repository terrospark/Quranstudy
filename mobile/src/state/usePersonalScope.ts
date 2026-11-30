import { useEffect } from 'react';
import { useActiveLearnerId } from '../api/queries';
import { GUEST_OWNER, restorePersonalScope, switchPersonalScope } from './personalScope';

/**
 * Keeps bookmarks and highlights on the person using the app: the active learner when signed in,
 * the guest when not. While the account is still loading, the last person's marks stay open.
 */
export function usePersonalScope(signedIn: boolean, loading: boolean): void {
  const learnerId = useActiveLearnerId();
  const owner = loading ? null : signedIn ? learnerId : GUEST_OWNER;
  useEffect(() => {
    void restorePersonalScope();
  }, []);
  useEffect(() => {
    if (owner) void switchPersonalScope(owner);
  }, [owner]);
}
