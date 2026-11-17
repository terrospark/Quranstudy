import { useEffect } from 'react';
import { reschedulePrayerNotifications } from './notifications';
import { usePrayerSettings } from './settings';
import { useCurrentPrayerLocation } from './location';

export function usePrayerNotificationSync() {
  const settings = usePrayerSettings();
  const currentLocation = useCurrentPrayerLocation();
  useEffect(() => {
    void reschedulePrayerNotifications(settings, currentLocation).catch(() => undefined);
  }, [settings, currentLocation]);
}
