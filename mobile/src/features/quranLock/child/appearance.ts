import { useCallback } from 'react';
import { copy } from '../../../copy';
import { ensureNotificationPermission } from '../../../notifications/permission';
import { useJariya } from '../../../theme/theme';
import { shieldColors } from '../self/useSelfLock';
import type { Appearance } from './syncChild';

/** The shield's and the notification's words on a child's phone. No second button: a child cannot unlock early. */
export function childShieldCopy(): Record<string, string> {
  return {
    title: copy.quranChildShieldTitle,
    subtitleLocked: copy.quranChildShieldSubtitleLocked,
    subtitleNoNotifications: copy.quranChildShieldSubtitleNoNotifications,
    primary: copy.quranChildShieldPrimary,
    notifyTitle: copy.quranChildNotifyTitle,
    notifyBody: copy.quranChildNotifyBody,
  };
}

/** Builds the appearance the Screen Time module is given with each sync (theme colours, words, notification permission). */
export function useChildAppearance(): () => Promise<Appearance> {
  const j = useJariya();
  return useCallback(
    async () => ({
      copy: childShieldCopy(),
      colors: shieldColors(j),
      notificationsAllowed: await ensureNotificationPermission({ ask: false }).catch(() => false),
    }),
    [j],
  );
}
