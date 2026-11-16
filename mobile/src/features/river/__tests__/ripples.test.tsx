import { render, screen } from '@testing-library/react-native';
import { withDelay, withTiming } from 'react-native-reanimated';
import { useA11y } from '../../../ui/a11y';
import { Ripples } from '../Ripples';

jest.mock('../../../ui/a11y', () => ({ useA11y: jest.fn() }));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<typeof import('react-native-reanimated')>('react-native-reanimated');
  return { ...actual, __esModule: true, default: actual.default, withTiming: jest.fn(actual.withTiming), withDelay: jest.fn(actual.withDelay) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.clearAllMocks();
  (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
});

it('draws one ring per ayah, capped at 10, plus the drop', async () => {
  await render(<Ripples count={4} />);
  expect(screen.getAllByTestId('ripple-ring', hidden)).toHaveLength(4);
  expect(screen.getByTestId('ripple-drop', hidden)).toBeTruthy();
  await render(<Ripples count={25} />);
  expect(screen.getAllByTestId('ripple-ring', hidden)).toHaveLength(10);
});

it('staggers the rings 90 ms apart and drops the drop over 500 ms', async () => {
  await render(<Ripples count={3} />);
  const delays = (withDelay as jest.Mock).mock.calls.map((c) => c[0]);
  expect(delays).toEqual(expect.arrayContaining([0, 90, 180]));
  expect((withTiming as jest.Mock).mock.calls.some((c) => c[1]?.duration === 500)).toBe(true);
});

it('Reduce Motion renders the final ripple frame at once', async () => {
  (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
  await render(<Ripples count={5} />);
  expect(screen.getAllByTestId('ripple-ring', hidden)).toHaveLength(5);
  expect(withTiming).not.toHaveBeenCalled();
  expect(withDelay).not.toHaveBeenCalled();
});
