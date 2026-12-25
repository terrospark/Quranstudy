import { router } from 'expo-router';
import { useReaderSettings } from '../../reader/readerSettings';
import { runHeroGo } from '../../today/heroGo';
import { openReadPortion } from '../openReadPortion';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(() => jest.clearAllMocks());

it('opens the portion in Study when the reader was left on the Mushaf', () => {
  useReaderSettings.getState().setLayout('mushaf');
  openReadPortion('/reader/34?verse=18');
  expect(useReaderSettings.getState().layout).toBe('wordByWord');
  expect(router.push).toHaveBeenCalledWith('/reader/34?verse=18');
});

it("does the same from Today's card", () => {
  useReaderSettings.getState().setLayout('mushaf');
  runHeroGo({ kind: 'read', path: '/reader/34?verse=18' }, undefined);
  expect(useReaderSettings.getState().layout).toBe('wordByWord');
});

it('changes no reader setting when it is already on Study', () => {
  useReaderSettings.getState().setLayout('wordByWord');
  const before = useReaderSettings.getState();
  openReadPortion('/reader/34');
  expect(useReaderSettings.getState()).toBe(before);
});
