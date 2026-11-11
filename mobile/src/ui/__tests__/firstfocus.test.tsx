import { renderHook } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';
import { useFirstFocus } from '../useFirstFocus';

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const focused = useIsFocused as jest.Mock;
beforeEach(() => focused.mockReturnValue(true));

describe('useFirstFocus', () => {
  it('is true immediately when focused on mount', async () => {
    const { result } = await renderHook(() => useFirstFocus());
    expect(result.current).toBe(true);
  });

  it('turns true on first focus and stays true after blur', async () => {
    focused.mockReturnValue(false);
    const { result, rerender } = await renderHook(() => useFirstFocus());
    expect(result.current).toBe(false);
    focused.mockReturnValue(true);
    await rerender(undefined);
    expect(result.current).toBe(true);
    focused.mockReturnValue(false);
    await rerender(undefined);
    expect(result.current).toBe(true);
  });

  it('is true without a navigator (plain unit tests)', async () => {
    focused.mockImplementation(() => {
      throw new Error('no navigator');
    });
    const { result } = await renderHook(() => useFirstFocus());
    expect(result.current).toBe(true);
  });
});
