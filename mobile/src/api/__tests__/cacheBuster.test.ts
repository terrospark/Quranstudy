import { cacheBuster } from '../persistCache';

// Read lazily: persistCache works out its buster on import, before this line runs.
const mockUpdates: { runtimeVersion: string | null; updateId: string | null } = { runtimeVersion: 'fp-1', updateId: 'ota-1' };
jest.mock('expo-updates', () => ({
  __esModule: true,
  get runtimeVersion() {
    return mockUpdates?.runtimeVersion ?? null;
  },
  get updateId() {
    return mockUpdates?.updateId ?? null;
  },
}));
jest.mock('../supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

it('keeps the saved answers across an over-the-air update, so Today opens on them', () => {
  const before = cacheBuster();
  mockUpdates.updateId = 'ota-2';
  expect(cacheBuster()).toBe(before);
});

it('drops them when the native app changes', () => {
  const before = cacheBuster();
  mockUpdates.runtimeVersion = 'fp-2';
  expect(cacheBuster()).not.toBe(before);
});
