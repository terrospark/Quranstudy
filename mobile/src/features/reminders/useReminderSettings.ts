import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useActiveLearnerId } from '../../api/queries';
import { copy } from '../../copy';
import { useLanguageCode } from '../../i18n/store';
import { ensureNotificationPermission } from '../../notifications/permission';
import { useIsGuest } from '../../state/auth';
import { PRAYER_NAMES, type PrayerName } from '../prayer/times';
import {
  isAnchor,
  remindersFor,
  shiftTime,
  useReminderPrefs,
  type ReminderAnchor,
  type ReminderKind,
} from './prefs';

export type AnchorOption = { value: string /* 'Fajr:15' | 'time' */; label: string };
export type ReminderRowModel = {
  kind: ReminderKind;
  label: string;
  enabled: boolean;
  /** Asks for notification permission only when turning on. */
  toggle(on: boolean): Promise<void>;
  whenOptions: AnchorOption[];
  whenValue: string;
  setWhen(value: string): void;
  /** 'HH:MM' for a set-time anchor, otherwise null. */
  time: string | null;
  earlier(): void;
  later(): void;
};

const KINDS: readonly ReminderKind[] = ['portion', 'review'];
const AFTER_CHOICES = [15, 30, 60] as const;
const STEP_MINUTES = 15;
const SEED_TIME: Record<ReminderKind, string> = { portion: '07:00', review: '20:00' };

const prayerLabel = (p: PrayerName) => copy[`prayer${p}` as const];

function whenOptions(): AnchorOption[] {
  const prayers = PRAYER_NAMES.flatMap((p) =>
    AFTER_CHOICES.map((min) => ({ value: `${p}:${min}`, label: copy.reminderAfterPrayer(min, prayerLabel(p)) })),
  );
  return [...prayers, { value: 'time', label: copy.reminderAtTime }];
}

function whenValueOf(anchor: ReminderAnchor): string {
  return anchor.kind === 'time' ? 'time' : `${anchor.prayer}:${anchor.after}`;
}

function parseWhen(value: string, seed: string): ReminderAnchor | null {
  if (value === 'time') return { kind: 'time', time: seed };
  const [prayer, after] = value.split(':');
  const anchor = { kind: 'prayer', prayer, after: Number(after) };
  return isAnchor(anchor) && AFTER_CHOICES.includes(anchor.after as (typeof AFTER_CHOICES)[number])
    ? anchor
    : null;
}

export function useReminderSettings(): {
  available: 'guest' | 'loading' | 'ready';
  permissionOff: boolean;
  rows: ReminderRowModel[];
  openSystemSettings(): void;
} {
  const guest = useIsGuest();
  const learnerId = useActiveLearnerId();
  const prefs = useReminderPrefs((s) => remindersFor(s, learnerId));
  const setEnabled = useReminderPrefs((s) => s.setEnabled);
  const setAnchor = useReminderPrefs((s) => s.setAnchor);
  const language = useLanguageCode();
  // null until the first check answers. `deniedByToggle` is sticky: a denied request keeps the hint up
  // (iOS re-checks on foreground right after its alert) until a later check finds permission granted.
  const [granted, setGranted] = useState<boolean | null>(null);
  const [deniedByToggle, setDeniedByToggle] = useState(false);

  const anyOn = KINDS.some((k) => prefs[k].enabled);
  const permissionOff = deniedByToggle || (anyOn && granted === false);

  // Checks on mount and whenever the app comes back to the foreground (the person may have changed it in Settings).
  useEffect(() => {
    if (guest) return;
    let live = true;
    const check = () => {
      void Notifications.getPermissionsAsync()
        .then((p) => {
          if (!live) return;
          setGranted(p.granted);
          if (p.granted) setDeniedByToggle(false);
        })
        .catch(() => {});
    };
    check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => { live = false; sub.remove(); };
  }, [guest]);

  const toggle = useCallback(async (kind: ReminderKind, on: boolean) => {
    if (!learnerId) return;
    if (on) {
      const ok = await ensureNotificationPermission({ ask: true });
      setGranted(ok);
      setDeniedByToggle(!ok);
      if (!ok) return;
    }
    setEnabled(learnerId, kind, on);
  }, [learnerId, setEnabled]);

  const openSystemSettings = useCallback(() => { void Linking.openSettings(); }, []);

  // Recomputed only when the interface language changes, so the option objects stay referentially stable.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `copy` reads the language store, so `language` is the real dependency
  const options = useMemo(() => whenOptions(), [language]);

  if (guest) return { available: 'guest', permissionOff: false, rows: [], openSystemSettings };
  if (!learnerId) return { available: 'loading', permissionOff: false, rows: [], openSystemSettings };
  const rows = KINDS.map((kind): ReminderRowModel => {
    const { enabled, anchor } = prefs[kind];
    const time = anchor.kind === 'time' ? anchor.time : null;
    const shift = (minutes: number) => {
      if (learnerId && time) setAnchor(learnerId, kind, { kind: 'time', time: shiftTime(time, minutes) });
    };
    return {
      kind,
      label: kind === 'portion' ? copy.reminderPortion : copy.reminderReview,
      enabled,
      toggle: (on) => toggle(kind, on),
      whenOptions: options,
      whenValue: whenValueOf(anchor),
      setWhen: (value) => {
        if (!learnerId || value === whenValueOf(anchor)) return;
        const next = parseWhen(value, SEED_TIME[kind]);
        if (next) setAnchor(learnerId, kind, next);
      },
      time,
      earlier: () => shift(-STEP_MINUTES),
      later: () => shift(STEP_MINUTES),
    };
  });
  return { available: 'ready', permissionOff, rows, openSystemSettings };
}
