import { copy } from '../../copy';
import { useInterfaceLanguage } from '../../i18n/store';
import { useWelcome } from '../../state/welcome';
import { ApiError, OFFLINE_MESSAGE } from '../errors';
import { errorText } from '../errorText';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const speak = (account: 'en' | 'ar' | 'ha') => {
  useWelcome.setState({ done: true });
  useInterfaceLanguage.setState({ account, byLearner: {} });
};
afterEach(() => useInterfaceLanguage.setState({ account: null, byLearner: {} }));

describe('errorText', () => {
  it('keeps the exact message for an English reader', () => {
    speak('en');
    expect(errorText(new ApiError(409, 'conflict', 'That name is taken.'), 'x')).toBe('That name is taken.');
    expect(errorText(new ApiError(0, 'offline', OFFLINE_MESSAGE))).toBe(OFFLINE_MESSAGE);
  });

  it.each(['ar', 'ha'] as const)('never shows an English message to a %s reader', (language) => {
    speak(language);
    expect(errorText(new ApiError(0, 'offline', OFFLINE_MESSAGE))).toBe(copy.offlineMessage);
    expect(copy.offlineMessage).not.toBe(OFFLINE_MESSAGE);
    expect(errorText(new ApiError(409, 'conflict', 'That name is taken.'), 'fallback')).toBe('fallback');
    const lines = [new ApiError(500), new ApiError(401, 'unauthorized', 'Please sign in again.'), new ApiError(0, 'no_learner', 'Choose a learner first.')].map((e) => errorText(e));
    expect(new Set(lines).size).toBe(3);
    for (const line of lines) expect(line).not.toMatch(/Something|Please|Choose/);
  });

  it('keeps a line of ours carried by a plain error, and uses the fallback for anything else', () => {
    speak('ha');
    expect(errorText(new Error(copy.errorMemorize))).toBe(copy.errorMemorize);
    expect(errorText('nope', 'fallback')).toBe('fallback');
  });
});
