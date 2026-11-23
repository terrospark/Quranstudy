import { resetSignedOutState } from './reset';
import { useChildDevice } from './childDevice';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../audio/player', () => ({ usePlayer: { getState: () => ({ stop: jest.fn() }) } }));
jest.mock('../audio/sleepTimer', () => ({ useSleepTimer: { getState: () => ({ clear: jest.fn() }) } }));

it('forgets the child when the session is reset, so a signed-out phone is no longer a child device', () => {
  useChildDevice.getState().set('l1');
  expect(useChildDevice.getState().learnerId).toBe('l1');
  resetSignedOutState();
  expect(useChildDevice.getState().learnerId).toBeNull();
});
