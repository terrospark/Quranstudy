import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import SignIn from '../../app/sign-in';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/api/supabase', () => ({ supabase: { auth: {} } }));

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 24 } };
const hidden = (label: string) => screen.getByLabelText(label).props.secureTextEntry;

it('shows and hides each password with its own eye button', async () => {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SignIn />
    </SafeAreaProvider>,
  );
  await fireEvent.press(screen.getByLabelText('Continue with email'));
  await fireEvent.press(screen.getByLabelText('Create account'));
  await fireEvent.changeText(screen.getByLabelText('Password'), 'secret-1');
  expect(hidden('Password')).toBe(true);
  expect(hidden('Confirm password')).toBe(true);

  await fireEvent.press(screen.getByLabelText('Password, show'));
  expect(hidden('Password')).toBe(false);
  expect(hidden('Confirm password')).toBe(true);
  // A password in plain sight must not be corrected or learned by the keyboard.
  expect(screen.getByLabelText('Password').props).toMatchObject({
    value: 'secret-1', autoCorrect: false, autoCapitalize: 'none', spellCheck: false,
  });

  await fireEvent.press(screen.getByLabelText('Password, hide'));
  expect(hidden('Password')).toBe(true);
  await fireEvent.press(screen.getByLabelText('Confirm password, show'));
  expect(hidden('Confirm password')).toBe(false);
});
