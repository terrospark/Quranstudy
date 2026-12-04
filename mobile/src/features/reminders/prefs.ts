import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { PRAYER_NAMES, type PrayerName } from '../prayer/times';

export type ReminderKind = 'portion' | 'review';
export const AFTER_PRAYER_MINUTES = [0, 15, 30, 60] as const;
export type ReminderAnchor =
  | { kind: 'prayer'; prayer: PrayerName; after: (typeof AFTER_PRAYER_MINUTES)[number] }
  | { kind: 'time'; time: string /* 'HH:MM' 24h, minutes a multiple of 15 */ };
export type ReminderPref = { enabled: boolean; anchor: ReminderAnchor };
export type LearnerReminders = Record<ReminderKind, ReminderPref>;

/** Both reminders are off until the learner turns them on, as with prayer alerts. */
export const DEFAULT_REMINDERS: LearnerReminders = Object.freeze({
  portion: Object.freeze({ enabled: false, anchor: Object.freeze({ kind: 'prayer', prayer: 'Fajr', after: 15 } as const) }),
  review: Object.freeze({ enabled: false, anchor: Object.freeze({ kind: 'prayer', prayer: 'Isha', after: 15 } as const) }),
});

export interface ReminderPrefsState {
  byLearner: Record<string, LearnerReminders>;
  setEnabled(learnerId: string, kind: ReminderKind, on: boolean): void;
  setAnchor(learnerId: string, kind: ReminderKind, anchor: ReminderAnchor): void;
}

const KINDS: readonly ReminderKind[] = ['portion', 'review'];
/** The same HH:MM shape the server's `reminder_time` uses. */
const TIME = /^([01]\d|2[0-3]):(00|15|30|45)$/;

export function isAnchor(v: unknown): v is ReminderAnchor {
  if (typeof v !== 'object' || v === null) return false;
  const a = v as Record<string, unknown>;
  if (a.kind === 'time') return typeof a.time === 'string' && TIME.test(a.time);
  if (a.kind === 'prayer') {
    return (
      (PRAYER_NAMES as readonly unknown[]).includes(a.prayer) &&
      (AFTER_PRAYER_MINUTES as readonly unknown[]).includes(a.after)
    );
  }
  return false;
}

/** A learner's reminders; anyone with nothing saved (or no learner) gets the defaults. */
export function remindersFor(state: Pick<ReminderPrefsState, 'byLearner'>, learnerId: string | null): LearnerReminders {
  return (learnerId && state.byLearner[learnerId]) || DEFAULT_REMINDERS;
}

/** 'HH:MM' moved by a number of minutes, wrapping at 24h: ('23:45', 15) gives '00:00'. */
export function shiftTime(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

function mergeLearner(saved: unknown): LearnerReminders {
  const s = (typeof saved === 'object' && saved !== null ? saved : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_REMINDERS };
  for (const kind of KINDS) {
    const p = s[kind] as Partial<ReminderPref> | null | undefined;
    if (p && typeof p.enabled === 'boolean' && isAnchor(p.anchor)) out[kind] = { enabled: p.enabled, anchor: p.anchor };
  }
  return out;
}

export const useReminderPrefs = create<ReminderPrefsState>()(
  persist(
    (set) => ({
      byLearner: {},
      setEnabled: (learnerId, kind, on) =>
        set((s) => {
          const cur = remindersFor(s, learnerId);
          return { byLearner: { ...s.byLearner, [learnerId]: { ...cur, [kind]: { ...cur[kind], enabled: on } } } };
        }),
      setAnchor: (learnerId, kind, anchor) =>
        set((s) => {
          if (!isAnchor(anchor)) return s;
          const cur = remindersFor(s, learnerId);
          return { byLearner: { ...s.byLearner, [learnerId]: { ...cur, [kind]: { ...cur[kind], anchor } } } };
        }),
    }),
    {
      name: 'jariya.reminders',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as { byLearner?: unknown };
        const raw = typeof saved.byLearner === 'object' && saved.byLearner !== null ? saved.byLearner : {};
        const byLearner: Record<string, LearnerReminders> = {};
        for (const [id, v] of Object.entries(raw)) byLearner[id] = mergeLearner(v);
        return { ...current, byLearner };
      },
    },
  ),
);
