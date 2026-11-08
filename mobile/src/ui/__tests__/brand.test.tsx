import { act, render, screen } from '@testing-library/react-native';
import { palette } from '../../theme/palettes';
import { useThemeSettings } from '../../theme/settings';
import { JeemIntro } from '../brand/JeemIntro';
import { JeemMark } from '../brand/JeemMark';
import { useA11y } from '../a11y';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../a11y', () => ({
  useA11y: jest.fn(),
  useIsActive: () => true,
}));

interface Json {
  type: string;
  props: Record<string, unknown>;
  children: Json[] | null;
}

function findByType(node: unknown, type: string): Json | undefined {
  const n = node as Json | Json[] | null;
  if (!n) return undefined;
  if (Array.isArray(n)) return n.map((c) => findByType(c, type)).find(Boolean);
  if (n.type === type) return n;
  return findByType(n.children, type);
}

/** '#RRGGBB' to the unsigned 0xFFRRGGBB integer react-native-svg puts on host props. */
const argb = (hex: string) => (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0;

const mockA11y = useA11y as jest.Mock;

beforeEach(() => {
  jest.useFakeTimers();
  mockA11y.mockReturnValue({ reduceMotion: false, reduceTransparency: false });
});
afterEach(() => jest.useRealTimers());

describe('JeemIntro', () => {
  it('calls onDone within a frame when Reduce Motion is on', async () => {
    mockA11y.mockReturnValue({ reduceMotion: true, reduceTransparency: false });
    const onDone = jest.fn();
    await render(<JeemIntro onDone={onDone} />);
    await act(async () => {
      jest.advanceTimersByTime(16);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('plays for about 1450 ms before calling onDone', async () => {
    const onDone = jest.fn();
    await render(<JeemIntro onDone={onDone} />);
    await act(async () => {
      jest.advanceTimersByTime(1399);
    });
    expect(onDone).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(101);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe('JeemMark', () => {
  it('fills the glyph with ink in dark mode', async () => {
    useThemeSettings.setState({ family: 'noor', appearance: 'dark' });
    await render(<JeemMark />);
    const glyph = findByType(screen.toJSON(), 'RNSVGPath');
    expect(glyph?.props.fill).toEqual({ type: 0, payload: argb(palette('noor', true).ink) });
  });
});
