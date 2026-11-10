import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ComingSoon } from '../ComingSoon';
import { ProfileButton } from '../ProfileButton';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../api/queries', () => ({
  useMe: () => ({ data: { learners: [{ id: 'l1', displayName: 'Omar' }] } }),
  useActiveLearnerId: () => 'l1',
}));
jest.mock('../a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

it('opens Settings with navigate, so a pushed screen never stacks a second tab shell', async () => {
  await render(<ProfileButton />);
  await fireEvent.press(screen.getByRole('button', { name: 'Profile and settings' }));
  expect(router.navigate).toHaveBeenCalledWith('/settings');
  expect(router.push).not.toHaveBeenCalled();
});

it('a pushed placeholder screen shows no profile button', async () => {
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ComingSoon title="Search" top={<></>} />
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Coming in the next update')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Profile and settings' })).toBeNull();
});
