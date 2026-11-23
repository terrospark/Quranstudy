import { useEffect } from 'react';
import { View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { captureRef } from 'react-native-view-shot';
import { useSnapshotSwap } from '../useSnapshotSwap';

jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));

let run: (change: () => void) => void = () => undefined;
function Host() {
  const { hostRef, overlay, run: swapRun } = useSnapshotSwap(true);
  useEffect(() => {
    run = swapRun;
  }, [swapRun]);
  return (
    <View ref={hostRef} collapsable={false}>
      {overlay}
    </View>
  );
}

describe('useSnapshotSwap', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('makes the change only once the still picture covers the screen, then uncovers it', async () => {
    (captureRef as jest.Mock).mockResolvedValue('file:///shot.jpg');
    await render(<Host />);
    const change = jest.fn();
    await act(async () => run(change));
    expect(change).not.toHaveBeenCalled();
    const photo = screen.getByTestId('freeroam-zoom-snapshot');
    await act(async () => fireEvent(photo.children[0] as never, 'load'));
    expect(change).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(500));
    expect(screen.queryByTestId('freeroam-zoom-snapshot')).toBeNull();
  });

  it('makes the change straight away when no picture can be taken', async () => {
    (captureRef as jest.Mock).mockRejectedValue(new Error('no view-shot'));
    await render(<Host />);
    const change = jest.fn();
    await act(async () => run(change));
    expect(change).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('freeroam-zoom-snapshot')).toBeNull();
  });
});
