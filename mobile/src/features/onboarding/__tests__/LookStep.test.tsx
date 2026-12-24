import { fireEvent, render, screen } from '@testing-library/react-native';
import { useThemeSettings } from '../../../theme/settings';
import { LookStep } from '../LookStep';

jest.mock('../../reader/useVerse', () => ({ useVerse: () => ({ verse: undefined }) }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const look = () => {
  const { family, colour, trim } = useThemeSettings.getState();
  return { family, colour, trim };
};
const selected = (id: string) => screen.getByTestId(`welcome-theme-${id}`).props.accessibilityState.selected;

it('marks the theme in use, and has no tile for a colour nobody picked', async () => {
  useThemeSettings.setState({ family: 'lapis', colour: null, trim: null });
  await render(<LookStep />);
  expect(selected('lapis')).toBe(true);
  expect(screen.queryByTestId('welcome-theme-own')).toBeNull();
});

it("keeps the Learner's own colour and ornament while they try a theme", async () => {
  const mine = { family: 'lapis' as const, colour: '#C62828', trim: 'silver' as const };
  useThemeSettings.setState(mine);
  await render(<LookStep />);
  expect(selected('own')).toBe(true);
  expect(selected('lapis')).toBe(false);
  await fireEvent.press(screen.getByTestId('welcome-theme-own'));
  expect(look()).toEqual(mine);
  await fireEvent.press(screen.getByTestId('welcome-theme-aurora'));
  expect(look()).toEqual({ family: 'aurora', colour: null, trim: null });
  await fireEvent.press(screen.getByTestId('welcome-theme-own'));
  expect(look()).toEqual(mine);
});

it('keeps an ornament picked for a ready-made theme', async () => {
  const mine = { family: 'lapis' as const, colour: null, trim: 'silver' as const };
  useThemeSettings.setState(mine);
  await render(<LookStep />);
  expect(selected('own')).toBe(true);
  expect(selected('lapis')).toBe(false);
  await fireEvent.press(screen.getByTestId('welcome-theme-aurora'));
  await fireEvent.press(screen.getByTestId('welcome-theme-own'));
  expect(look()).toEqual(mine);
});
