import { renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useIsChildDevice } from '../../../state/childDevice';
import { useSettingsGroups } from '../settingsGroups';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => 'l1' }));
jest.mock('../../../state/auth', () => ({ useIsGuest: () => false }));
jest.mock('../../../state/childDevice', () => ({ useIsChildDevice: jest.fn(() => false) }));
jest.mock('../../../native/quranSelfLock', () => ({ isSelfLockAvailable: () => true }));
jest.mock('../../reminders/useReminderSettings', () => ({ useReminderSettings: () => ({ rows: [] }) }));
jest.mock('../sections', () => ({ useReciterName: () => 'Reciter' }));

const rows = async () => {
  const { result } = await renderHook(() => useSettingsGroups({ open: false, toggle: () => {} }));
  return result.current.groups.flatMap((g) => g.items);
};
const ids = async () => (await rows()).map((r) => r.id);

it('gives a Parent the account, family, Daily Portion and Quran Lock rows', async () => {
  (useIsChildDevice as jest.Mock).mockReturnValue(false);
  expect(await ids()).toEqual(expect.arrayContaining(['account', 'family', 'portion', 'quran-lock']));
});

it("leaves the Parent's rows out on a Child Device and opens the child's own menu instead", async () => {
  (useIsChildDevice as jest.Mock).mockReturnValue(true);
  const all = await ids();
  for (const id of ['account', 'family', 'portion', 'quran-lock']) expect(all).not.toContain(id);
  expect(all).toEqual(expect.arrayContaining(['my-profile', 'reader', 'language', 'reciter', 'prayer-times', 'privacy']));
  (await rows()).find((r) => r.id === 'my-profile')!.onPress!();
  expect(router.push).toHaveBeenCalledWith('/child-menu');
});
