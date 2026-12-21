// State and actions for the iPhone self-lock screen (app/quran-self-lock.tsx).
// The native module owns the truth (App Group, read by the Screen Time
// extensions); this hook reads it back and walks the turn-on steps in order:
// Daily Portion → Screen Time permission → apps → Jariya → notifications.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { copy } from '../../../copy';
import { ensureNotificationPermission } from '../../../notifications/permission';
import { quranSelfLockNative, type PickedCounts, type SelfLockNativeState } from '../../../native/quranSelfLock';
import { useIsChildDevice } from '../../../state/childDevice';
import { useJariya } from '../../../theme/theme';
import { EARLY_UNLOCKS_PER_DAY, LATEST_START_MINUTES, clampStartMinutes } from './rules';
import { selfLockOwner, setSelfLockOwner } from './bridge';
import { SELF_LOCK_OWNER_QUERY, useSelfLockOwner } from './ownerQuery';

export const DEFAULT_START_MINUTES = 9 * 60;
export const START_STEP_MINUTES = 30;
export { LATEST_START_MINUTES };

/** What turning on asks the screen to show next. */
export type TurnOnStep =
  | 'needsPortion'
  | 'denied'
  | 'cancelled'
  | 'noApps'
  | 'jariya'
  | 'jariyaRetry'
  | 'done';

/** Nothing picked: the picker's Done with every count at zero is the same as backing out. */
const pickedNothing = (c: PickedCounts) => c.apps + c.categories + c.websites === 0;

export function clampStart(minutes: number): number {
  return clampStartMinutes(minutes);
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

/**
 * Writes the current words and colours onto a lock that is already on, keeping its start time and
 * what it blocks. Runs from the app root, so the shield follows a language or theme change at once.
 * Does nothing when the lock is off or is a child's.
 */
export async function resendShield(colors: Record<string, string>): Promise<void> {
  const s = await quranSelfLockNative.state();
  if (!s || !s.enabled || s.mode === 'child') return;
  const allowed = await ensureNotificationPermission({ ask: false }).catch(() => false);
  await quranSelfLockNative.configure({
    enabled: true,
    startMinutes: clampStart(s.startMinutes),
    copy: shieldCopy(),
    colors,
    notificationsAllowed: allowed,
  });
}

export interface SelfLock {
  state: SelfLockNativeState | null;
  /** The Learner who owns the lock on this phone, or null (also while it is still being read). */
  owner: string | null;
  busy: boolean;
  refresh: () => Promise<void>;
  /** Step 1–3. Returns 'jariya' when the screen should explain the Jariya step next. */
  turnOn: () => Promise<TurnOnStep>;
  /** Step 4–5: pick Jariya, then notifications, then switch the lock on. */
  chooseJariya: () => Promise<TurnOnStep>;
  turnOff: () => Promise<void>;
  /** 'noApps' when Done was tapped with nothing picked; null otherwise. */
  chooseApps: () => Promise<TurnOnStep | null>;
  setStart: (minutes: number) => Promise<void>;
}

/**
 * @param learnerId the Learner turning the lock on; only their Daily Portion opens it.
 * @param hasDailyPortion false when that Learner has no Daily Portion (nothing to read, so no lock).
 */
export function useSelfLock(learnerId: string | null, hasDailyPortion: boolean): SelfLock {
  const j = useJariya();
  const qc = useQueryClient();
  const childDevice = useIsChildDevice();
  const { data: savedOwner } = useSelfLockOwner();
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

  // Edits made here (start time, apps) re-send the whole config: keep the notification answer current.
  // The shield's words and colours are re-sent from the app root (resendShield), not from here.
  const enabled = state?.enabled === true;
  useEffect(() => {
    if (!enabled) return;
    void ensureNotificationPermission({ ask: false })
      .then((ok) => {
        notificationsAllowed.current = ok;
      })
      .catch(() => {});
  }, [enabled]);

  /**
   * True when this screen must leave the lock alone: a child's phone and a child-mode lock belong
   * to the Parent (their PIN), and a lock another profile on this phone turned on is theirs.
   */
  const leaveAlone = useCallback(async (): Promise<boolean> => {
    if (childDevice) return true;
    const s = await quranSelfLockNative.state();
    if (s?.mode === 'child') return true;
    if (s?.enabled) {
      const owner = await selfLockOwner();
      if (owner && owner !== learnerId) return true;
    }
    return false;
  }, [childDevice, learnerId]);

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
        if (await leaveAlone()) return 'cancelled';
        if (!learnerId || !hasDailyPortion) return 'needsPortion';
        const auth = await quranSelfLockNative.requestAuthorization();
        if (auth !== 'approved') return 'denied';
        const picked = await quranSelfLockNative.pickApps(pickerCopy(copy.quranSelfLockPickApps));
        if (!picked) return 'cancelled';
        if (pickedNothing(picked)) return 'noApps';
        return 'jariya';
      }),
    [guard, learnerId, hasDailyPortion, leaveAlone],
  );

  const chooseJariya = useCallback(
    () =>
      guard(async (): Promise<TurnOnStep> => {
        if (!learnerId) return 'needsPortion';
        if (await leaveAlone()) return 'cancelled';
        const ok = await quranSelfLockNative.pickJariya(pickerCopy(copy.quranSelfLockPickJariya));
        if (!ok) return 'jariyaRetry';
        // Optional: without it the shield tells the Learner to open Jariya themselves.
        notificationsAllowed.current = await ensureNotificationPermission({ ask: true }).catch(() => false);
        // Owner first: an enabled lock with no owner could never be opened by reading. If switching
        // on fails, the earlier owner goes back.
        const before = await selfLockOwner();
        await setSelfLockOwner(learnerId);
        try {
          await send(true);
        } catch (e) {
          await setSelfLockOwner(before);
          throw e;
        }
        // The root sync reads the owner once and keeps it: tell it, so it can open the apps at once
        // when today's Daily Portion is already read.
        await qc.invalidateQueries({ queryKey: SELF_LOCK_OWNER_QUERY });
        return 'done';
      }),
    [guard, learnerId, send, qc, leaveAlone],
  );

  const turnOff = useCallback(
    () =>
      guard(async () => {
        if (await leaveAlone()) return;
        await send(false);
        await setSelfLockOwner(null);
        await qc.invalidateQueries({ queryKey: SELF_LOCK_OWNER_QUERY });
      }),
    [guard, send, qc, leaveAlone],
  );

  const chooseApps = useCallback(
    () =>
      guard(async (): Promise<TurnOnStep | null> => {
        if (await leaveAlone()) return null;
        const picked = await quranSelfLockNative.pickApps(pickerCopy(copy.quranSelfLockPickApps));
        if (!picked) return null;
        if (pickedNothing(picked)) return 'noApps';
        if (enabled) await send(true);
        return null;
      }),
    [guard, send, enabled, leaveAlone],
  );

  const setStart = useCallback(
    (minutes: number) =>
      guard(async () => {
        if (await leaveAlone()) return;
        startRef.current = clampStart(minutes);
        await send(enabled, startRef.current);
      }),
    [guard, send, enabled, leaveAlone],
  );

  return { state, owner: savedOwner ?? null, busy, refresh, turnOn, chooseJariya, turnOff, chooseApps, setStart };
}
