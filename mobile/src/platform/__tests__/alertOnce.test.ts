import { Alert, type AlertButton } from 'react-native';
import { setTapGuardForTests } from '../../ui/tapGuard';
import { alertOnce } from '../alertOnce';

beforeEach(() => setTapGuardForTests(true));
afterAll(() => setTapGuardForTests(false));

it('shows one alert for a double tap, and the next one after a button is pressed', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const onConfirm = jest.fn();
  const ask = () => alertOnce('Sign out?', 'body', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', onPress: onConfirm }]);
  ask();
  ask();
  expect(alert).toHaveBeenCalledTimes(1);
  const buttons = alert.mock.calls[0][2] as AlertButton[];
  buttons[1].onPress?.();
  expect(onConfirm).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  await Promise.resolve();
  ask();
  expect(alert).toHaveBeenCalledTimes(2);
  alert.mockRestore();
});
