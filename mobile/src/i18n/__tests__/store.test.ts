import { getLocales } from 'expo-localization';
import { useLearner } from '../../state/learner';
import { useWelcome } from '../../state/welcome';
import { currentLanguage, t, useInterfaceLanguage } from '../store';

jest.mock('../generated/catalog', () => jest.requireActual('../../test-utils/catalogMock').catalogMock);
jest.mock('expo-localization', () => ({ getLocales: jest.fn(() => [{ languageTag: 'en-US' }]) }));

const device = (tag: string) => (getLocales as jest.Mock).mockReturnValue([{ languageTag: tag }]);

beforeEach(() => {
  useInterfaceLanguage.setState({ account: null, byLearner: {} });
  useLearner.setState({ learnerId: null });
  useWelcome.setState({ done: false });
  device('en-US');
});

it('keeps an existing install in English even when the device is Arabic', () => {
  useWelcome.setState({ done: true });
  device('ar-SA');
  expect(currentLanguage()).toBe('en');
});

it('follows the device on a fresh install', () => {
  device('ha-NG');
  expect(currentLanguage()).toBe('ha');
});

it("uses the active Learner's language, else the Account's", () => {
  const { setLanguage } = useInterfaceLanguage.getState();
  setLanguage('fr', null);
  setLanguage('ar', 'learner-a');
  useLearner.setState({ learnerId: 'learner-b' });
  expect(currentLanguage()).toBe('fr');
  useLearner.setState({ learnerId: 'learner-a' });
  expect(currentLanguage()).toBe('ar');
});

it('falls through a saved language that is no longer shown', () => {
  useInterfaceLanguage.setState({ account: 'de' as never, byLearner: {} });
  useWelcome.setState({ done: true });
  expect(currentLanguage()).toBe('en');
});

it('t() speaks the current language', () => {
  useInterfaceLanguage.getState().setLanguage('ha', null);
  expect(t('search' as never)).toBe('Bincika');
  useInterfaceLanguage.getState().setLanguage('ar', null);
  expect(t('search' as never)).toBe('بحث');
});
