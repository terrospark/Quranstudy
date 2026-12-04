import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_REMINDERS, isAnchor, remindersFor, shiftTime, useReminderPrefs } from '../prefs';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(() => useReminderPrefs.setState({ byLearner: {} }));

it('gives a learner with nothing saved the defaults, both off', () => {
  expect(remindersFor({ byLearner: {} }, 'a')).toEqual(DEFAULT_REMINDERS);
  expect(DEFAULT_REMINDERS.portion.enabled).toBe(false);
  expect(DEFAULT_REMINDERS.review.enabled).toBe(false);
  expect(remindersFor({ byLearner: {} }, null)).toEqual(DEFAULT_REMINDERS);
});

it('keeps each learner separate', () => {
  useReminderPrefs.getState().setEnabled('a', 'portion', true);
  const state = useReminderPrefs.getState();
  expect(remindersFor(state, 'a').portion.enabled).toBe(true);
  expect(remindersFor(state, 'a').review.enabled).toBe(false);
  expect(remindersFor(state, 'b')).toEqual(DEFAULT_REMINDERS);
});

it('saves a valid anchor', () => {
  const anchor = { kind: 'time', time: '07:30' } as const;
  useReminderPrefs.getState().setAnchor('a', 'review', anchor);
  expect(remindersFor(useReminderPrefs.getState(), 'a').review.anchor).toEqual(anchor);
});

it('ignores anchors it does not know', () => {
  const s = useReminderPrefs.getState();
  s.setAnchor('a', 'portion', { kind: 'time', time: '25:00' });
  s.setAnchor('a', 'portion', { kind: 'time', time: '07:10' });
  s.setAnchor('a', 'portion', { kind: 'prayer', prayer: 'Lunch' } as never);
  s.setAnchor('a', 'portion', { kind: 'prayer', prayer: 'Fajr', after: 7 } as never);
  expect(useReminderPrefs.getState().byLearner).toEqual({});
});

it('validates anchors', () => {
  expect(isAnchor({ kind: 'prayer', prayer: 'Asr', after: 30 })).toBe(true);
  expect(isAnchor({ kind: 'time', time: '23:45' })).toBe(true);
  expect(isAnchor({ kind: 'time', time: '24:00' })).toBe(false);
  expect(isAnchor(null)).toBe(false);
  expect(isAnchor('Fajr')).toBe(false);
});

it('merges garbage in saved state back to the defaults, keeping what is valid', async () => {
  const portion = { enabled: true, anchor: { kind: 'time', time: '06:15' } };
  await AsyncStorage.setItem(
    'jariya.reminders',
    JSON.stringify({
      state: { byLearner: { a: { portion, review: { enabled: 'yes', anchor: { kind: 'prayer', prayer: 'Lunch' } } }, b: 7 } },
      version: 1,
    }),
  );
  await useReminderPrefs.persist.rehydrate();
  const state = useReminderPrefs.getState();
  expect(remindersFor(state, 'a').portion).toEqual(portion);
  expect(remindersFor(state, 'a').review).toEqual(DEFAULT_REMINDERS.review);
  expect(remindersFor(state, 'b')).toEqual(DEFAULT_REMINDERS);
});

it('shifts a time, wrapping at midnight', () => {
  expect(shiftTime('06:00', -15)).toBe('05:45');
  expect(shiftTime('23:45', 15)).toBe('00:00');
  expect(shiftTime('00:00', -15)).toBe('23:45');
});

it('hands out defaults nobody can change', () => {
  expect(Object.isFrozen(DEFAULT_REMINDERS)).toBe(true);
  expect(Object.isFrozen(DEFAULT_REMINDERS.portion)).toBe(true);
  expect(Object.isFrozen(DEFAULT_REMINDERS.portion.anchor)).toBe(true);
});
