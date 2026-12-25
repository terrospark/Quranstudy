import { render } from '@testing-library/react-native';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { ScreenStatusBar, StatusBarScreen, stackStatusBar } from '../ScreenStatusBar';

jest.mock('expo-status-bar', () => ({ StatusBar: jest.fn(() => null) }));

const os = Platform.OS;
const setOS = (value: typeof os) => Object.defineProperty(Platform, 'OS', { value, configurable: true });
const setOptions = jest.fn();
const navigation = { setOptions };

beforeEach(() => jest.clearAllMocks());
afterEach(() => setOS(os));

// On an iPhone the native stack answers for the status bar, so a StatusBar component alone is not heard.
it('tells the native screen its status bar colour on an iPhone, and again when it changes', async () => {
  setOS('ios');
  const tree = (style: 'light' | 'dark') => (
    <StatusBarScreen navigation={navigation}>
      <ScreenStatusBar style={style} />
    </StatusBarScreen>
  );
  const view = await render(tree('light'));
  expect(setOptions).toHaveBeenLastCalledWith({ statusBarStyle: 'light' });
  await view.rerender(tree('dark'));
  expect(setOptions).toHaveBeenLastCalledWith({ statusBarStyle: 'dark' });
  expect(setOptions).toHaveBeenCalledTimes(2);
});

it('leaves Android to the StatusBar component', async () => {
  setOS('android');
  await render(
    <StatusBarScreen navigation={navigation}>
      <ScreenStatusBar style="light" hidden animated />
    </StatusBarScreen>,
  );
  expect(setOptions).not.toHaveBeenCalled();
  expect(jest.mocked(StatusBar).mock.calls[0]![0]).toEqual({ style: 'light', hidden: true, animated: true });
  expect(stackStatusBar(false)).toEqual({});
});

it('gives every other screen dark text on a light theme and light text on a dark one', () => {
  setOS('ios');
  expect(stackStatusBar(false)).toEqual({ statusBarStyle: 'dark' });
  expect(stackStatusBar(true)).toEqual({ statusBarStyle: 'light' });
});

it('draws outside a stack too', async () => {
  setOS('ios');
  await render(<ScreenStatusBar style="dark" />);
  expect(jest.mocked(StatusBar)).toHaveBeenCalled();
});
