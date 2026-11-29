import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { reschedulePrayerNotifications } from './notifications';
import { usePrayerSettings } from './settings';
import { useCurrentPrayerLocation } from './location';

/**
 * Keeps the prayer alerts scheduled for the coming days. Mounted once at the app root, so the
 * alerts are renewed whenever the app opens or returns to the foreground, not only when a prayer
 * screen is visible. Settings changes reschedule straight away.
 */
export function usePrayerNotificationSync() {
  const settings = usePrayerSettings();
  const currentLocation = useCurrentPrayerLocation();
  const [foregrounds, setForegrounds] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setForegrounds((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    void reschedulePrayerNotifications(settings, currentLocation).catch(() => undefined);
  }, [settings, currentLocation, foregrounds]);
}
