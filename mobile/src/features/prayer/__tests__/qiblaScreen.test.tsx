import { act, fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState, Linking } from 'react-native';
import * as Location from 'expo-location';
import { requestPrayerLocation } from '../location';
import { QiblaScreen } from '../QiblaScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false, canAskAgain: false }),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  watchHeadingAsync: jest.fn(),
}));

describe('the Qibla compass', () => {
  it('turns the compass off when the screen closes before it has started', async () => {
    let grant: (value: { granted: boolean }) => void = () => {};
    jest.mocked(Location.requestForegroundPermissionsAsync).mockReturnValue(
      new Promise((done) => { grant = done; }) as never,
    );
    const remove = jest.fn();
    jest.mocked(Location.watchHeadingAsync).mockResolvedValue({ remove } as never);
    const screen = await render(<QiblaScreen />);
    await screen.unmount();
    await act(async () => grant({ granted: true }));
    expect(Location.watchHeadingAsync).toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('turns the compass off when the screen closes after it started', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
    const remove = jest.fn();
    jest.mocked(Location.watchHeadingAsync).mockResolvedValue({ remove } as never);
    const screen = await render(<QiblaScreen />);
    await act(async () => {});
    expect(remove).not.toHaveBeenCalled();
    await screen.unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('says when the phone faces the Qibla, and goes back from a round Back button instead of Done', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
    let onHeading: (h: { trueHeading: number; magHeading: number; accuracy: number }) => void = () => {};
    jest.mocked(Location.watchHeadingAsync).mockImplementation(async (cb) => {
      onHeading = cb as never;
      return { remove: jest.fn() } as never;
    });
    const screen = await render(<QiblaScreen />);
    await act(async () => {});
    const bearing = Number(/bearing (\d+)°/.exec(screen.getByText(/Qibla bearing/).props.children as string)![1]);
    await act(async () => onHeading({ trueHeading: bearing, magHeading: bearing, accuracy: 3 }));
    expect(screen.getByText('You are facing the Qibla')).toBeTruthy();
    expect(screen.queryByText('Done')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.back).toHaveBeenCalled();
  });

  it('offers to allow location, and asks again when pressed', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as never);
    const screen = await render(<QiblaScreen />);
    await act(async () => {});
    const button = screen.getByRole('button', { name: 'Allow location' });
    jest.mocked(Location.requestForegroundPermissionsAsync).mockClear();
    jest.mocked(Location.watchHeadingAsync).mockResolvedValue({ remove: jest.fn() } as never);
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
    await fireEvent.press(button);
    await act(async () => {});
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled();
    expect(screen.queryByTestId('qibla-allow')).toBeNull();
  });

  it('opens Settings once location was refused for good, and starts by itself on return', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    let toState: (state: 'active') => void = () => {};
    const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation((_, cb) => {
      toState = cb as never;
      return { remove: jest.fn() } as never;
    });
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: false } as never);
    const screen = await render(<QiblaScreen />);
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: 'Open Settings' }));
    expect(open).toHaveBeenCalledTimes(1);

    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
    jest.mocked(Location.watchHeadingAsync).mockResolvedValue({ remove: jest.fn() } as never);
    await act(async () => toState('active'));
    await act(async () => {});
    expect(screen.queryByTestId('qibla-allow')).toBeNull();
    open.mockRestore();
    listen.mockRestore();
  });

  it('asks for the place again once when the compass runs, not without end', async () => {
    let asked = 0;
    // Stops answering after 20 tries so that a loop shows as a count, not as a hung test.
    jest.mocked(Location.getForegroundPermissionsAsync).mockImplementation(() =>
      ++asked < 20 ? Promise.resolve({ granted: false, canAskAgain: false } as never) : new Promise(() => {}),
    );
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
    jest.mocked(Location.watchHeadingAsync).mockImplementation(async (cb) => {
      cb({ trueHeading: 10, magHeading: 10, accuracy: 3 });
      return { remove: jest.fn() } as never;
    });
    await requestPrayerLocation(); // The place was refused earlier.
    asked = 0;
    await render(<QiblaScreen />);
    await act(async () => {});
    expect(asked).toBe(1);
  });
});
