import { act, renderHook } from '@testing-library/react-native';
import { useStartingVerseHighlight } from '../startingVerseHighlight';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('starting verse highlight', () => {
  it('stays visible for five seconds, then clears', async () => {
    const { result } = await renderHook(() => useStartingVerseHighlight('2:12'));

    expect(result.current).toBe('2:12');
    await act(async () => void jest.advanceTimersByTime(4_999));
    expect(result.current).toBe('2:12');
    await act(async () => void jest.advanceTimersByTime(1));
    expect(result.current).toBeNull();
  });

  it('does not highlight an invalid or absent target', async () => {
    const { result } = await renderHook(() => useStartingVerseHighlight(null));

    expect(result.current).toBeNull();
    await act(async () => void jest.advanceTimersByTime(5_000));
    expect(result.current).toBeNull();
  });
});
