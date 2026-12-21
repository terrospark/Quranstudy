import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { dateInTimeZone } from '../../../api/dates';
import { useDailyPortion } from '../../../api/queries';
import { useLanguageCode } from '../../../i18n/store';
import { isSelfLockAvailable } from '../../../native/quranSelfLock';
import { useIsChildDevice } from '../../../state/childDevice';
import { useJariya } from '../../../theme/theme';
import { disableSelfLock, markSelfLockDone, selfLockOwner, setSelfLockOwner } from './bridge';
import { SELF_LOCK_OWNER_QUERY, useSelfLockOwner } from './ownerQuery';
import { resendShield, shieldColors } from './useSelfLock';

export { SELF_LOCK_OWNER_QUERY, useSelfLockOwner };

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
      void (async () => {
        // This answer may have been cached for an owner who has since turned the lock off: only
        // the Learner who owns the lock now can have it switched off by losing their Daily Portion.
        if ((await selfLockOwner()) !== owner) return;
        await disableSelfLock();
        await setSelfLockOwner(null);
        await qc.invalidateQueries({ queryKey: SELF_LOCK_OWNER_QUERY });
      })().catch(() => {});
    } else if (completed) {
      void markSelfLockDone(owner).catch(() => {});
    }
  }, [owner, completed, noPortion, qc]);

  // The shield speaks the Interface Language and wears the theme, so a change of either (or the
  // app opening) puts the current words and colours on a lock that is on. Not on a child's phone.
  const language = useLanguageCode();
  const colors = JSON.stringify(shieldColors(useJariya()));
  useEffect(() => {
    if (childDevice || !isSelfLockAvailable()) return;
    void resendShield(JSON.parse(colors)).catch(() => {});
  }, [childDevice, language, colors]);
}
