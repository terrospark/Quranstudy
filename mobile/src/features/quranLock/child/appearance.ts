import { useCallback } from 'react';
import { ensureNotificationPermission } from '../../../notifications/permission';
import { useJariya } from '../../../theme/theme';
import { shieldColors } from '../self/useSelfLock';
import { childShieldCopy } from './shieldCopy';
import type { Appearance } from './syncChild';

export { childShieldCopy };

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
