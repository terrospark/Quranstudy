import { act, fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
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
});
