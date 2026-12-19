// State and actions for the iPhone self-lock screen (app/quran-self-lock.tsx).
// The native module owns the truth (App Group, read by the Screen Time
// extensions); this hook reads it back and walks the turn-on steps in order:
// Daily Portion → Screen Time permission → apps → Jariya → notifications.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { copy } from '../../../copy';
import { useLanguageCode } from '../../../i18n/store';
import { ensureNotificationPermission } from '../../../notifications/permission';
import { quranSelfLockNative, type PickedCounts, type SelfLockNativeState } from '../../../native/quranSelfLock';
import { useJariya } from '../../../theme/theme';
import { EARLY_UNLOCKS_PER_DAY } from './rules';
import { setSelfLockOwner } from './bridge';

export const DEFAULT_START_MINUTES = 9 * 60;
export const START_STEP_MINUTES = 30;
/** The lock window runs to 23:59 and Screen Time needs at least 15 minutes, so 23:00 is the latest start. */
export const LATEST_START_MINUTES = 23 * 60;

/** What turning on asks the screen to show next. */
export type TurnOnStep = 'needsPortion' | 'denied' | 'cancelled' | 'jariya' | 'jariyaRetry' | 'done';

export function clampStart(minutes: number): number {
  return Math.min(LATEST_START_MINUTES, Math.max(0, Math.round(minutes)));
}

/** "09:00", the same HH:MM shape the reminder times use. */
export function formatStart(minutes: number): string {
  const m = clampStart(minutes);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** "8 apps, 2 categories", or "None chosen". */
export function pickedSummary(c: PickedCounts | null | undefined): string {
  if (!c) return copy.quranSelfLockNoneChosen;
  const parts: string[] = [];
  if (c.apps > 0) parts.push(copy.quranSelfLockAppsCount(c.apps));
  if (c.categories > 0) parts.push(copy.quranSelfLockCategoriesCount(c.categories));
  if (c.websites > 0) parts.push(copy.quranSelfLockWebsitesCount(c.websites));
  return parts.length ? parts.join(', ') : copy.quranSelfLockNoneChosen;
}

/** The line under the switch: locked, open because read, or open until the Lock Start Time. */
export function statusLine(s: Pick<SelfLockNativeState, 'lockedNow' | 'doneToday' | 'startMinutes'>): string {
  if (s.lockedNow) return copy.quranSelfLockStatusLocked;
  if (s.doneToday) return copy.quranSelfLockStatusDone;
  return copy.quranSelfLockStatusBefore({ time: formatStart(s.startMinutes) });
}

/**
 * The words the shield and its notification show, in the current Interface Language. The
 * extensions can't read the app's catalog, so the app writes them into the App Group.
 */
export function shieldCopy(): Record<string, string> {
  const out: Record<string, string> = {
    title: copy.quranSelfLockShieldTitle,
    subtitleLocked: copy.quranSelfLockShieldSubtitle,
    subtitleNoNotifications: copy.quranSelfLockShieldSubtitleNoNotifications,
    primary: copy.quranSelfLockShieldOpen,
    wait: copy.quranSelfLockShieldWait,
    noneLeft: copy.quranSelfLockShieldNoneLeft,
    notifyTitle: copy.quranSelfLockNotifyTitle,
    notifyBody: copy.quranSelfLockNotifyBody,
  };
  for (let n = 1; n <= EARLY_UNLOCKS_PER_DAY; n++) out[`early${n}`] = copy.quranSelfLockShieldEarly(n);
  return out;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** The shield's colours from the app's theme; only plain #RRGGBB values go (the extension parses those). */
export function shieldColors(j: {
  bg: string;
  ink: string;
  muted: string;
  buttonFill: string;
  buttonInk: string;
  accent: string;
}) {
  const want: Record<string, string> = {
    background: j.bg,
    title: j.ink,
    subtitle: j.muted,
    primaryBg: j.buttonFill,
    primaryText: j.buttonInk,
    secondaryText: j.accent,
  };
  return Object.fromEntries(Object.entries(want).filter(([, v]) => HEX.test(v)));
}

export interface SelfLock {
  state: SelfLockNativeState | null;
  busy: boolean;
  refresh: () => Promise<void>;
  /** Step 1–3. Returns 'jariya' when the screen should explain the Jariya step next. */
  turnOn: () => Promise<TurnOnStep>;
  /** Step 4–5: pick Jariya, then notifications, then switch the lock on. */
  chooseJariya: () => Promise<TurnOnStep>;
  turnOff: () => Promise<void>;
  chooseApps: () => Promise<void>;
  setStart: (minutes: number) => Promise<void>;
}

/**
 * @param learnerId the Learner turning the lock on; only their Daily Portion opens it.
 * @param hasDailyPortion false when that Learner has no Daily Portion (nothing to read, so no lock).
 */
export function useSelfLock(learnerId: string | null, hasDailyPortion: boolean): SelfLock {
  const j = useJariya();
  const language = useLanguageCode();
  const [state, setState] = useState<SelfLockNativeState | null>(null);
  const [busy, setBusy] = useState(false);
  const notificationsAllowed = useRef(false);
  const startRef = useRef(DEFAULT_START_MINUTES);

  const refresh = useCallback(
    () =>
      quranSelfLockNative.state().then((s) => {
        if (s) startRef.current = s.startMinutes;
        setState(s);
      }),
    [],
  );

  const send = useCallback(
    (enabled: boolean, startMinutes = startRef.current) =>
      quranSelfLockNative.configure({
        enabled,
        startMinutes: clampStart(startMinutes),
        copy: shieldCopy(),
        colors: shieldColors(j),
        notificationsAllowed: notificationsAllowed.current,
      }),
    [j],
  );

  // First read, and again whenever Jariya comes back to the front (Screen Time may have been revoked).
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  // The shield speaks the Interface Language and wears the theme: resend when either changes.
  const enabled = state?.enabled === true;
  useEffect(() => {
    if (!enabled) return;
    void ensureNotificationPermission({ ask: false }).then((ok) => {
      notificationsAllowed.current = ok;
      return send(true);
    });
  }, [enabled, language, send]);

  const guard = useCallback(
    async <T>(fn: () => Promise<T>): Promise<T> => {
      setBusy(true);
      try {
        return await fn();
      } finally {
        setBusy(false);
        void refresh();
      }
    },
    [refresh],
  );

  const pickerCopy = (title: string) => ({ title, done: copy.done, cancel: copy.cancel });

  const turnOn = useCallback(
    () =>
      guard(async (): Promise<TurnOnStep> => {
        if (!learnerId || !hasDailyPortion) return 'needsPortion';
        const auth = await quranSelfLockNative.requestAuthorization();
        if (auth !== 'approved') return 'denied';
        const picked = await quranSelfLockNative.pickApps(pickerCopy(copy.quranSelfLockPickApps));
        if (!picked) return 'cancelled';
        return 'jariya';
      }),
    [guard, learnerId, hasDailyPortion],
  );

  const chooseJariya = useCallback(
    () =>
      guard(async (): Promise<TurnOnStep> => {
        if (!learnerId) return 'needsPortion';
        const ok = await quranSelfLockNative.pickJariya(pickerCopy(copy.quranSelfLockPickJariya));
        if (!ok) return 'jariyaRetry';
        // Optional: without it the shield tells the Learner to open Jariya themselves.
        notificationsAllowed.current = await ensureNotificationPermission({ ask: true }).catch(() => false);
        await send(true);
        await setSelfLockOwner(learnerId);
        return 'done';
      }),
    [guard, learnerId, send],
  );

  const turnOff = useCallback(
    () =>
      guard(async () => {
        await send(false);
        await setSelfLockOwner(null);
      }),
    [guard, send],
  );

  const chooseApps = useCallback(
    () =>
      guard(async () => {
        const picked = await quranSelfLockNative.pickApps(pickerCopy(copy.quranSelfLockPickApps));
        if (picked && enabled) await send(true);
      }),
    [guard, send, enabled],
  );

  const setStart = useCallback(
    (minutes: number) =>
      guard(async () => {
        startRef.current = clampStart(minutes);
        await send(enabled, startRef.current);
      }),
    [guard, send, enabled],
  );

  return { state, busy, refresh, turnOn, chooseJariya, turnOff, chooseApps, setStart };
}
