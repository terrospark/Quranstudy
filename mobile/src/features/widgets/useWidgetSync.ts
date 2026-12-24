import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { t, useLanguageCode } from '../../i18n/store';
import { hasWidgets, publishWidgets } from '../../native/jariyaWidgets';
import { useAdhkar } from '../../state/adhkar';
import { useAuth } from '../../state/auth';
import { useIsChildDevice } from '../../state/childDevice';
import { accentHex } from '../../theme/accents';
import { palette } from '../../theme/palettes';
import { useLook } from '../../theme/look';
import { useAccessibilityPrefs, useDecorStrength, useGlassOn } from '../../ui/a11y';
import { cityForTimeZone, DEFAULT_CITY_ID } from '../prayer/cities';
import { useCurrentPrayerLocation, usePrayerLocationStatus } from '../prayer/location';
import { prayerDays, prayerScheduleSettings, type PrayerDay } from '../prayer/schedule';
import { usePrayerSettings } from '../prayer/settings';
import { usePortionHero } from '../today/usePortionHero';
import { ADHKAR_WIDGET_DAYS, PRAYER_WIDGET_DAYS, adhkarFaces, neutralPortion, portionFaces, prayerFaces } from './faces';
import { heldDays, holdTimes, toHeld, useLiveTimes } from './liveTimes';
import { widgetColours } from './widgetLook';

/** Bead taps and settings come in bursts; the widgets are redrawn once after them. */
export const SETTLE_MS = 800;

/**
 * Keeps the home-screen widgets fed with the coming days: on opening, when anything they show
 * changes, and at once when the app is left. Mounted once at the app root; `ready` is false until
 * the saved settings are read back, so a widget never shows the defaults.
 */
export function useWidgetSync(ready: boolean): void {
  const language = useLanguageCode();
  const family = useLook('family');
  const appearance = useLook('appearance');
  const accent = accentHex(useLook('accent'));
  const { increaseContrast } = useAccessibilityPrefs();
  const decor = useDecorStrength();
  const strength = useGlassOn() ? decor : 0;

  const settings = usePrayerSettings();
  // Only read here: this runs at the app root, and asking would put the permission prompt over the welcome.
  const current = useCurrentPrayerLocation();
  const status = usePrayerLocationStatus();
  const schedule = prayerScheduleSettings(settings, current);
  // The same rule as the Hisnul Muslim card: a chosen city, a live fix, or a near-enough guess.
  const guessing = settings.useDeviceLocation && !current;
  const near = guessing && settings.cityId === DEFAULT_CITY_ID
    ? cityForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
    : undefined;
  const placeKnown = !guessing || settings.cityId !== DEFAULT_CITY_ID || near != null;
  const liveTimesRead = useLiveTimes((s) => s.ready);

  const progress = useAdhkar((s) => s.progress);
  const learnerId = useActiveLearnerId();
  const signedIn = useAuth((s) => s.state) === 'in';
  const isChild = useIsChildDevice();
  // Not signed in is not proof of a sign-out (offline reads the same), so then the portion is left as
  // it is; it expires by itself at midnight, and resetSignedOutState clears it on a real sign-out.
  const portion = useDailyPortion(signedIn || isChild ? learnerId : null).data;
  const view = usePortionHero(portion);

  const publishedFor = useRef<string | null>(null);
  const publish = () => {
    if (!ready || !liveTimesRead || !hasWidgets()) return;
    const now = new Date();
    const colours = (dark: boolean) => widgetColours(palette(family, dark, increaseContrast, accent), strength);
    const method = JSON.stringify([
      schedule.method, schedule.asrSchool, schedule.highLatitudeRule, schedule.adjustments, schedule.hijriAdjustment,
    ]);
    let name = near ? t('widgets.nearCity', { city: near.name }) : (schedule.city?.name ?? '');
    let timeZone = schedule.city?.timeZone ?? 'UTC';
    let days: PrayerDay[] | null = null;
    try {
      if (placeKnown) days = prayerDays(schedule, now, PRAYER_WIDGET_DAYS);
    } catch (error) {
      if (__DEV__) console.warn('Could not work out the prayer times for the widgets', error);
    }
    if (guessing && status !== 'denied') {
      // No fix yet, or it failed: a guessed city may be hundreds of kilometres off, so times from the
      // last real fix come first, while they last.
      const held = useLiveTimes.getState().held;
      const kept = heldDays(held, method, now);
      if (held && kept) ({ days, name, timeZone } = { days: kept, name: held.name, timeZone: held.timeZone });
    } else {
      // A chosen city or a refused permission is an answer: the old place is forgotten.
      holdTimes(days && !guessing && settings.useDeviceLocation ? toHeld(method, name, timeZone, days) : null);
    }
    const switched = learnerId !== null && publishedFor.current !== null && publishedFor.current !== learnerId;
    let faces = switched ? [neutralPortion()] : null;
    try {
      faces = portionFaces(portion, view, now) ?? faces;
    } catch (error) {
      // A time zone this phone does not know: its midnight cannot be found, so nothing is claimed.
      faces = [neutralPortion()];
      if (__DEV__) console.warn('Could not work out the portion for the widget', error);
    }
    if (learnerId) publishedFor.current = learnerId;
    publishWidgets({
      look: { rtl: language === 'ar', light: colours(appearance === 'dark'), dark: colours(appearance !== 'light') },
      prayer: prayerFaces(days, { name, timeZone }, now),
      adhkar: adhkarFaces(days?.slice(0, ADHKAR_WIDGET_DAYS) ?? null, timeZone, progress, now),
      portion: faces,
    });
  };
  const latest = useRef(publish);
  useEffect(() => {
    latest.current = publish;
  });

  const key = JSON.stringify([
    ready, language, family, appearance, accent, increaseContrast, strength, schedule, placeKnown, status, liveTimesRead,
    learnerId, portion, view,
  ]);
  useEffect(() => {
    const timer = setTimeout(() => latest.current(), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [key, progress]);

  useEffect(() => {
    // Leaving the app must not wait for the timer: it may never fire in the background.
    const sub = AppState.addEventListener('change', () => latest.current());
    return () => sub.remove();
  }, []);
}
