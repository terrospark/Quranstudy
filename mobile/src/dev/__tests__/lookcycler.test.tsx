import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Appearance, Text } from 'react-native';
import { useGlassOn } from '../../ui/a11y';
import { useInLookPreview, useLook } from '../../theme/look';
import { useThemeSettings } from '../../theme/settings';
import { CYCLE, DevLookCycler, useLookCycler } from '../LookCycler';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ usePathname: () => '/today' }));

function Probe() {
  const family = useLook('family');
  const appearance = useLook('appearance');
  const preview = useInLookPreview();
  const glass = useGlassOn();
  return <Text testID="probe">{`${family}/${appearance}/${preview ? 'preview' : 'saved'}/${glass ? 'glass' : 'flat'}`}</Text>;
}

const probe = () => screen.getByTestId('probe').props.children as string;
const dev = (globalThis as unknown as { __DEV__: boolean }).__DEV__;
let setScheme: jest.SpyInstance;

beforeEach(() => {
  setScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  useLookCycler.setState({ at: null });
  useThemeSettings.setState({ family: 'lapis', appearance: 'light', glass: 'balanced', reduceGlass: false });
});
afterEach(() => {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = dev;
  setScheme.mockRestore();
});

it('is only its children in a release build, even if the cycler state is set', async () => {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
  useLookCycler.setState({ at: 3 });
  await render(
    <DevLookCycler>
      <Probe />
    </DevLookCycler>,
  );
  const bare = JSON.stringify(screen.toJSON());
  expect(probe()).toBe('lapis/light/saved/glass');
  expect(screen.queryByTestId('dev-look-chip')).toBeNull();
  expect(setScheme).not.toHaveBeenCalled();
  await screen.unmount();
  await render(<Probe />);
  expect(JSON.stringify(screen.toJSON())).toBe(bare);
});

it('changes nothing while it is off: saved look, saved Reduce glass, no label, no scheme call', async () => {
  useThemeSettings.setState({ reduceGlass: true });
  await render(
    <DevLookCycler>
      <Probe />
    </DevLookCycler>,
  );
  expect(probe()).toBe('lapis/light/saved/flat');
  expect(screen.queryByTestId('dev-look-chip')).toBeNull();
  expect(setScheme).not.toHaveBeenCalled();
});

it('steps through every theme without saving, and long press returns to the saved look', async () => {
  const saved = JSON.stringify(useThemeSettings.getState());
  await render(
    <DevLookCycler>
      <Probe />
    </DevLookCycler>,
  );
  const seen: string[] = [];
  for (let i = 0; i < CYCLE.length; i++) {
    await act(async () => useLookCycler.getState().next());
    seen.push(probe().split('/').slice(0, 2).join('/'));
  }
  expect(seen).toEqual(CYCLE.map((c) => `${c.family}/${c.appearance}`));
  expect(setScheme).toHaveBeenLastCalledWith('dark');
  expect(JSON.stringify(useThemeSettings.getState())).toBe(saved);

  await fireEvent(screen.getByTestId('dev-look-chip'), 'longPress');
  expect(probe()).toBe('lapis/light/saved/glass');
  expect(screen.queryByTestId('dev-look-chip')).toBeNull();
  expect(setScheme).toHaveBeenLastCalledWith('light');
});

it('a three-finger touch starts it; one or two fingers do not', async () => {
  await render(
    <DevLookCycler>
      <Probe />
    </DevLookCycler>,
  );
  const root = screen.getByTestId('dev-look-root');
  await fireEvent(root, 'touchStart', { nativeEvent: { touches: [1, 2] } });
  expect(useLookCycler.getState().at).toBeNull();
  await fireEvent(root, 'touchStart', { nativeEvent: { touches: [1, 2, 3] } });
  expect(useLookCycler.getState().at).toBe(0);
});
