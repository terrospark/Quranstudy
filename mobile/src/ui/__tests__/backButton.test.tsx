import { fireEvent, render, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { I18nManager, StyleSheet } from 'react-native';
import { useInterfaceLanguage } from '../../i18n/store';
import { useWelcome } from '../../state/welcome';
import { BackButton } from '../BackButton';

const isRTL = I18nManager.isRTL;
const setRTL = (value: boolean) => Object.defineProperty(I18nManager, 'isRTL', { configurable: true, value });
beforeEach(() => useWelcome.setState({ done: true }));
afterEach(() => {
  setRTL(isRTL);
  useInterfaceLanguage.setState({ account: null, byLearner: {} });
});

const drawing = () => JSON.stringify(screen.toJSON());

it('is a named button of 44 pt that goes back', async () => {
  const onPress = jest.fn();
  await render(<BackButton testID="leave" onPress={onPress} />);
  const button = screen.getByRole('button', { name: 'Back' });
  const { width, height } = StyleSheet.flatten(button.props.style);
  expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
  await fireEvent.press(screen.getByTestId('leave'));
  expect(onPress).toHaveBeenCalledTimes(1);
});

it('turns its arrow round and is named in Arabic', async () => {
  setRTL(false);
  await render(<BackButton onPress={jest.fn()} />);
  const left = drawing();
  await screen.unmount();
  setRTL(true);
  useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
  await render(<BackButton onPress={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'رجوع' })).toBeTruthy();
  expect(drawing().replace('رجوع', 'Back')).not.toBe(left);
});

it('no screen writes its own "‹ Back" any more', () => {
  const root = join(__dirname, '../../..');
  // A developer screen, and one that another branch is changing.
  const left = ['app/quran-lock-spike.tsx', 'src/screens/learn/LearnPathNative.tsx'];
  const found = ['app', 'src']
    .flatMap((dir) => readdirSync(join(root, dir), { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile() && f.name.endsWith('.tsx') && !f.parentPath.includes('__tests__'))
    .map((f) => join(f.parentPath, f.name))
    .filter((path) => /‹ (Back|\{copy\.readerBack|\$\{copy\.(readerBack|quranLockParentBack))/.test(readFileSync(path, 'utf8')))
    .map((path) => relative(root, path));
  expect(found.sort()).toEqual(left);
});
