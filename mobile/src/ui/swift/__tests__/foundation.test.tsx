import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PixelRatio, Text as RNText } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { font } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { swiftUIScreens } from '../available';
import { SwiftButton } from '../SwiftButton';
import { SwiftCard } from '../SwiftCard';
import { ProfileToolbarButton, SwiftScreen } from '../SwiftScreen';
import { SwiftError, SwiftLoading } from '../SwiftStatus';
import { swiftFont } from '../type';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));
jest.mock('../../NowPlaying', () => ({ useTabContentInset: () => 76 }));
jest.mock('../../../api/queries', () => ({
  useMe: () => ({ data: { learners: [{ id: 'L1', displayName: 'aminu' }] } }),
  useActiveLearnerId: () => 'L1',
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 59, bottom: 34, left: 0, right: 0 };
const wrap = (el: React.ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

type Mod = { $type: string; params: unknown[] };
const mods = (el: { props: { modifiers?: Mod[] } }) => el.props.modifiers ?? [];

describe('swift foundation', () => {
  it('turns SwiftUI screens on for iOS only', () => {
    expect(swiftUIScreens()).toBe(true);
  });

  it('swiftFont maps a UI type token to its bundled English face at its size', () => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1);
    expect(swiftFont('display', 22)).toEqual(font({ family: 'BricolageGrotesque-Bold', size: 22 }));
    jest.restoreAllMocks();
  });

  it('scales SwiftUI text to the shared 200% Dynamic Type cap', () => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(3);
    expect(swiftFont('ui', 16)).toEqual(font({ family: 'InstrumentSans-Regular', size: 32 }));
    jest.restoreAllMocks();
  });

  it('SwiftScreen draws a large native title, the trailing toolbar, the children and the bottom clearance', async () => {
    await render(
      wrap(
        <SwiftScreen title="Today" trailing={<ProfileToolbarButton />} testID="screen">
          <RNText>body</RNText>
        </SwiftScreen>,
      ),
    );
    const scroll = screen.getByTestId('swift-scroll');
    expect(mods(scroll)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ $type: 'navigationTitle', params: ['Today'] }),
        expect.objectContaining({ $type: 'navigationBarTitleDisplayMode', params: ['large'] }),
      ]),
    );
    expect(screen.getByText('body')).toBeTruthy();
    const profile = screen.getByRole('button', { name: 'Profile and settings' });
    expect(screen.getByText('A')).toBeTruthy();
    await fireEvent.press(profile);
    expect(router.navigate).toHaveBeenCalledWith('/settings');
    // 76 (tab bar + pill) + 34 (home indicator) + 16
    expect(screen.getByTestId('swift-bottom-clearance').props.minLength).toBe(126);
  });

  it('SwiftScreen pushed above the tabs clears only the home indicator', async () => {
    await render(
      wrap(
        <SwiftScreen title="Settings" pushed testID="screen">
          <RNText>body</RNText>
        </SwiftScreen>,
      ),
    );
    // 34 (home indicator) + 16, without the 76 a tab screen leaves for the bar and pill
    expect(screen.getByTestId('swift-bottom-clearance').props.minLength).toBe(50);
  });

  it('SwiftScreen refresh handler reaches the scroll view', async () => {
    const onRefresh = jest.fn(async () => undefined);
    await render(
      wrap(
        <SwiftScreen title="T" onRefresh={onRefresh}>
          <RNText>x</RNText>
        </SwiftScreen>,
      ),
    );
    const refresh = mods(screen.getByTestId('swift-scroll')).find((m) => m.$type === 'refreshable');
    expect(refresh).toBeTruthy();
    await (refresh!.params[0] as () => Promise<void>)();
    expect(onRefresh).toHaveBeenCalled();
  });

  it('SwiftButton is a named button; disabled blocks the press', async () => {
    const onPress = jest.fn();
    await render(<SwiftButton label="Continue reading" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue reading' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await render(<SwiftButton label="Off" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Off' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('SwiftCard is a button only when it has onPress and a label', async () => {
    const onPress = jest.fn();
    await render(
      <SwiftCard onPress={onPress} label="Root of the day: ح م د" testID="card">
        <RNText>inner</RNText>
      </SwiftCard>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Root of the day: ح م د' }));
    expect(onPress).toHaveBeenCalled();
    await screen.unmount();
    await render(
      <SwiftCard testID="plain">
        <RNText>inner</RNText>
      </SwiftCard>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('inner')).toBeTruthy();
  });

  it('SwiftError shows the message and retries; SwiftLoading is a progressbar', async () => {
    const onRetry = jest.fn();
    await render(<SwiftError error={new Error('Network down')} onRetry={onRetry} />);
    expect(screen.getByText('Network down')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(onRetry).toHaveBeenCalled();
    await screen.unmount();
    await render(<SwiftLoading label="Loading the river" />);
    expect(screen.getByRole('progressbar', { name: 'Loading the river' })).toBeTruthy();
  });
});
