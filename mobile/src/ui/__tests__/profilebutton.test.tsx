import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useChildDevice } from '../../state/childDevice';
import { ProfileButton } from '../ProfileButton';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
let mockAgeBand = 'under_13';
jest.mock('../../api/queries', () => ({
  useMe: () => ({ data: { learners: [{ id: 'l1', displayName: 'Omar', ageBand: mockAgeBand }] } }),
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

it('opens the child menu, not Settings, on a younger child\'s phone', async () => {
  (router.navigate as jest.Mock).mockClear();
  useChildDevice.getState().set('l1');
  await render(<ProfileButton />);
  await fireEvent.press(screen.getByRole('button', { name: 'My profile' }));
  expect(router.navigate).toHaveBeenCalledWith('/child-menu');
  useChildDevice.getState().set(null);
});

it("opens Settings on a teenager's phone", async () => {
  (router.navigate as jest.Mock).mockClear();
  mockAgeBand = '13_17';
  useChildDevice.getState().set('l1');
  await render(<ProfileButton />);
  await fireEvent.press(screen.getByRole('button', { name: 'Profile and settings' }));
  expect(router.navigate).toHaveBeenCalledWith('/settings');
  useChildDevice.getState().set(null);
  mockAgeBand = 'under_13';
});

it("Today's settings look draws the sliders icon, not the initial, and still opens Settings", async () => {
  (router.navigate as jest.Mock).mockClear();
  await render(<ProfileButton look="settings" />);
  expect(screen.getByTestId('settings-button-icon')).toBeTruthy();
  expect(screen.queryByText('O')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Profile and settings' }));
  expect(router.navigate).toHaveBeenCalledWith('/settings');
});

it('every other tab keeps the initial', async () => {
  await render(<ProfileButton />);
  expect(screen.getByText('O')).toBeTruthy();
  expect(screen.queryByTestId('settings-button-icon')).toBeNull();
});
