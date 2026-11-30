import { resetRestartPrompt } from '../../src/i18n/direction';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, I18nManager, Text } from 'react-native';
import Index from '../../app/index';
import Language from '../../app/language';
import { useInterfaceLanguage } from '../../src/i18n/store';
import { useAuth } from '../../src/state/auth';
import { useLearner } from '../../src/state/learner';
import { useWelcome } from '../../src/state/welcome';
import { waitFor } from '../../src/test-utils/waitFor';

jest.mock('../../src/i18n/generated/catalog', () => {
  const actual = jest.requireActual('../../src/i18n/generated/catalog');
  const lang = (code: string, name: string, nativeName: string, rtl = false, coverage = 1) => ({
    code,
    name,
    nativeName,
    rtl,
    reviewed: code === 'en',
    coverage,
  });
  return {
    languages: [
      lang('en', 'English', 'English'),
      lang('ar', 'Arabic', 'العربية', true),
      lang('ha', 'Hausa', 'Hausa'),
      lang('de', 'German', 'Deutsch', false, 0.4),
    ],
    loaders: { en: actual.loaders.en, ar: () => ({ languageContinue: 'متابعة' }), ha: () => ({}) },
  };
});
let mockDevice = 'ha-NG';
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockDevice }] }));
jest.mock('../../src/i18n/direction', () => ({
  ...jest.requireActual('../../src/i18n/direction'),
  restartForDirection: jest.fn(() => Promise.resolve()),
}));

const routes = {
  index: Index,
  language: Language,
  welcome: () => <Text>Welcome screen</Text>,
  today: () => <Text>Today screen</Text>,
  settings: () => <Text>Settings screen</Text>,
};

beforeEach(() => {
  mockDevice = 'ha-NG';
  useInterfaceLanguage.setState({ account: null, byLearner: {} });
  useWelcome.setState({ done: false, audience: null, level: null });
  useLearner.setState({ learnerId: null });
  useAuth.getState().set('out');
  Object.defineProperty(I18nManager, 'isRTL', { value: false, configurable: true });
  resetRestartPrompt();
  jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('opens a fresh install on the picker, with the device language first and selected', async () => {
  await renderRouter(routes, { initialUrl: '/' });
  await waitFor(() => screen.getByText('Choose your language'));
  const rows = screen.getAllByRole('radio');
  expect(rows.map((r) => r.props.accessibilityLabel)).toEqual(['Hausa, Beta', 'English', 'العربية, Arabic, Beta']);
  expect(rows[0].props.accessibilityState).toMatchObject({ selected: true });
});

it('filters by English or native name', async () => {
  await renderRouter(routes, { initialUrl: '/language' });
  await fireEvent.changeText(screen.getByPlaceholderText('Search languages'), 'ara');
  expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['العربية, Arabic, Beta']);
});

it('previews the screen in the tapped language before saving it', async () => {
  await renderRouter(routes, { initialUrl: '/language' });
  await fireEvent.press(screen.getByRole('radio', { name: 'العربية, Arabic, Beta' }));
  expect(screen.getByRole('button', { name: 'متابعة' })).toBeTruthy();
  expect(useInterfaceLanguage.getState().account).toBeNull();
});

it('during onboarding saves the Account language and goes on to the welcome questions', async () => {
  mockDevice = 'en-US';
  await renderRouter(routes, { initialUrl: '/' });
  await waitFor(() => screen.getByText('Choose your language'));
  await fireEvent.press(screen.getByRole('radio', { name: 'Hausa, Beta' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await waitFor(() => screen.getByText('Welcome screen'));
  expect(useInterfaceLanguage.getState().account).toBe('ha');
});

it('from Settings saves for the active Learner and asks to restart for a new direction', async () => {
  useWelcome.setState({ done: true });
  useLearner.setState({ learnerId: 'L1' });
  await renderRouter(routes, { initialUrl: '/language?from=settings' });
  await fireEvent.press(screen.getByRole('radio', { name: 'العربية, Arabic, Beta' }));
  await fireEvent.press(screen.getByRole('button', { name: 'متابعة' }));
  expect(useInterfaceLanguage.getState().byLearner).toEqual({ L1: 'ar' });
  expect(useInterfaceLanguage.getState().account).toBeNull();
  expect(I18nManager.forceRTL).toHaveBeenCalledWith(true);
  expect(Alert.alert).toHaveBeenCalledWith('Restart Jariya', expect.any(String), expect.any(Array));
});

it('keeps existing installs out of the picker', async () => {
  useWelcome.setState({ done: true });
  await renderRouter(routes, { initialUrl: '/' });
  await waitFor(() => screen.getByText('Today screen'));
});

it('asks to restart again when the same pending direction is saved a second time', async () => {
  useWelcome.setState({ done: true });
  useLearner.setState({ learnerId: 'L1' });
  await renderRouter(routes, { initialUrl: '/language?from=settings' });
  await fireEvent.press(screen.getByRole('radio', { name: 'العربية, Arabic, Beta' }));
  // The alert is mocked, so the picker stays open: the second press is a second explicit save.
  await fireEvent.press(screen.getByRole('button', { name: 'متابعة' }));
  await fireEvent.press(screen.getByRole('button', { name: 'متابعة' }));
  expect(Alert.alert).toHaveBeenCalledTimes(2);
});

it('leaves the entry screen even when saved onboarding state never finishes loading', async () => {
  // The root layout already waits (with a timeout) before any screen shows; waiting again here
  // would bring the blank screen back.
  jest.spyOn(useWelcome.persist, 'hasHydrated').mockReturnValue(false);
  await renderRouter(routes, { initialUrl: '/' });
  await waitFor(() => screen.getByText('Choose your language'));
});


it('says so when the search matches no language', async () => {
  await renderRouter(routes, { initialUrl: '/language' });
  await fireEvent.changeText(screen.getByPlaceholderText('Search languages'), 'zzz');
  expect(screen.queryAllByRole('radio')).toHaveLength(0);
  expect(screen.getByText('No languages found')).toBeTruthy();
});
