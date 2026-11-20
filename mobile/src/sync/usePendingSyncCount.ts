import { useEffect, useState } from 'react';
import { currentUserId } from './identity';
import { pendingCount, subscribeOutbox } from './outbox';

/**
 * Reactive count of queued offline writes for the signed-in account. Used by both the
 * native SyncBadge and the SwiftUI Journey screen. Does NOT start a drain — the root
 * useOutboxDrain owns that.
 */
export function usePendingSyncCount(): number {
  const [count, setCount] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void currentUserId().then((id) => {
      if (alive) setUserId(id);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    void pendingCount(userId).then(setCount);
    const unsub = subscribeOutbox(userId, () => {
      void pendingCount(userId).then(setCount);
    });
    return unsub;
  }, [userId]);

  return count;
}
