import { useEffect, useState } from 'react';
import { currentUserId } from './identity';
import { pendingCount, subscribeOutbox } from './outbox';
import { startDrainOnActive } from './drain';

/**
 * Starts the outbox drain for the signed-in account and exposes the number of
 * pending/failed writes for an optional UI badge. Mount once near the app root.
 */
export function useOutboxDrain(enabled: boolean): number {
  const [userId, setUserId] = useState<string | null>(null);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void currentUserId().then((id) => {
      if (alive) setUserId(id);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  useEffect(() => {
    const id = enabled ? userId : null;
    if (!id) return;
    void pendingCount(id).then(setCount);
    const unsub = subscribeOutbox(id, () => {
      void pendingCount(id).then(setCount);
    });
    const stop = startDrainOnActive(id);
    return () => {
      unsub();
      stop();
    };
  }, [enabled, userId]);

  return enabled ? count : 0;
}
