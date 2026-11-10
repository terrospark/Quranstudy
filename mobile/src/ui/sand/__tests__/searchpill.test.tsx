import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { SearchPill } from '../SearchPill';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 3, fontScale: 1 }),
}));
let mockDark = false;
jest.mock('../../../theme/theme', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { palette: pal } = require('../../../theme/palettes');
  return { useJariya: () => pal('sand', mockDark) };
});
jest.mock('../../a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const flat = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, number>;

beforeEach(() => jest.clearAllMocks());

describe('SearchPill', () => {
  it('SearchPill pushes /search and is at least 44 high', async () => {
    for (const width of [390, 1194]) {
      mockWidth = width;
      const { unmount } = await render(<SearchPill />);
      await fireEvent.press(screen.getByRole('button', { name: 'Search' }));
      expect(router.push).toHaveBeenCalledWith('/search');
      expect(flat(screen.getByTestId('search-pill')).height).toBeGreaterThanOrEqual(44);
      await unmount();
      jest.clearAllMocks();
    }
  });

  it('calls a given onPress instead', async () => {
    const onPress = jest.fn();
    await render(<SearchPill onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Search' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('is a 52 pt round icon button under 480 wide and a Search pill from 480', async () => {
    mockWidth = 479;
    const { unmount } = await render(<SearchPill />);
    const round = flat(screen.getByTestId('search-pill'));
    expect(round.width).toBe(52);
    expect(round.height).toBe(52);
    expect(screen.queryByText('Search')).toBeNull();
    await unmount();
    mockWidth = 480;
    await render(<SearchPill />);
    expect(screen.getByText('Search')).toBeTruthy();
    expect(flat(screen.getByTestId('search-pill')).width).toBeGreaterThan(52);
  });

  it.each([false, true])('the Search text is 4.5:1 on the pill surface (dark=%s)', async (dark) => {
    mockDark = dark;
    mockWidth = 1194;
    await render(<SearchPill />);
    const p = palette('sand', dark);
    const color = StyleSheet.flatten(screen.getByText('Search').props.style).color as string;
    expect(contrast(color, p.surface)).toBeGreaterThanOrEqual(4.5);
    mockDark = false;
  });
});
