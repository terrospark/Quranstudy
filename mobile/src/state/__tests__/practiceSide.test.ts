import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePracticeSide } from '../practiceSide';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('usePracticeSide', () => {
  it('defaults to words', () => {
    expect(usePracticeSide.getState().side).toBe('words');
  });

  it('keeps the side it was given and persists it', async () => {
    usePracticeSide.getState().setSide('grammar');
    expect(usePracticeSide.getState().side).toBe('grammar');
    await new Promise<void>((r) => setTimeout(r, 0));
    const stored = JSON.parse((await AsyncStorage.getItem('jariya.practiceSide')) as string);
    expect(stored).toEqual({ state: { side: 'grammar' }, version: 1 });
    usePracticeSide.getState().setSide('words');
    expect(usePracticeSide.getState().side).toBe('words');
  });
});
