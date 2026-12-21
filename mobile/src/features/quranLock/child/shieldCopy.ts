import { copy } from '../../../copy';

/** The words that change when the Parent's lock also waits for the morning or evening adhkar ("Adhkar counts too"). */
export const childAdhkarCopy = (): Record<string, string> => ({
  subtitleLocked: copy.quranChildShieldSubtitleLockedAdhkar,
  subtitleNoNotifications: copy.quranChildShieldSubtitleNoNotificationsAdhkar,
  notifyBody: copy.quranChildNotifyBodyAdhkar,
});

/**
 * The shield's and the notification's words on a child's phone. No second button: a child cannot unlock early.
 * The Screen Time module keeps these words from the last configure, so each sync passes them again.
 */
export function childShieldCopy(requireAdhkar = false): Record<string, string> {
  return {
    title: copy.quranChildShieldTitle,
    subtitleLocked: copy.quranChildShieldSubtitleLocked,
    subtitleNoNotifications: copy.quranChildShieldSubtitleNoNotifications,
    primary: copy.quranChildShieldPrimary,
    notifyTitle: copy.quranChildNotifyTitle,
    notifyBody: copy.quranChildNotifyBody,
    ...(requireAdhkar ? childAdhkarCopy() : {}),
  };
}
