import { act, renderHook } from '@testing-library/react-native';
import { haptics } from '../../../haptics';
import { usePinchReadout } from '../pinchReadout';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));

describe('the size readout while pinching', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows nothing until a pinch starts', async () => {
    const { result } = await renderHook(() => usePinchReadout(650));
    expect(result.current.readout).toBeNull();
  });

  it('stays up for as long as the fingers are down', async () => {
    const { result } = await renderHook(() => usePinchReadout(650));
    await act(async () => result.current.show(1.2));
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(result.current.readout).toBe(1.2);
    await act(async () => result.current.show(1.3));
    expect(result.current.readout).toBe(1.3);
  });

  it('lingers a moment after the fingers lift, then goes', async () => {
    const { result } = await renderHook(() => usePinchReadout(650));
    await act(async () => result.current.show(1.2));
    await act(async () => result.current.linger());
    await act(async () => {
      jest.advanceTimersByTime(649);
    });
    expect(result.current.readout).toBe(1.2);
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.readout).toBeNull();
  });

  it('keeps the readout when a second pinch starts while it lingers', async () => {
    const { result } = await renderHook(() => usePinchReadout(650));
    await act(async () => result.current.show(1.2));
    await act(async () => result.current.linger());
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await act(async () => result.current.show(1.25));
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(result.current.readout).toBe(1.25);
  });

  it('ticks when asked', async () => {
    const { result } = await renderHook(() => usePinchReadout(650));
    result.current.tick();
    expect(haptics.select).toHaveBeenCalledTimes(1);
  });
});
