import { mergeReaderSettings, useReaderSettings } from '../readerSettings';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('reader settings persistence defaults', () => {
  it('starts with the reader defaults for the new preferences', () => {
    expect(useReaderSettings.getState()).toMatchObject({
      showWordMeanings: true,
      translationId: 20,
      translationScale: 1,
      readerStyle: 'classic',
      keepScreenOn: false,
    });
  });

  it('fills new preferences with defaults when hydrating an older saved state', () => {
    const migrated = mergeReaderSettings({ fontScale: 1.2, script: 'indopak', showTranslation: false, translationId: 85 }, useReaderSettings.getState());
    expect(migrated).toMatchObject({
      fontScale: 1.2,
      script: 'indopak',
      showTranslation: false,
      translationId: 85,
      showWordMeanings: true,
      translationScale: 1,
      readerStyle: 'classic',
      keepScreenOn: false,
    });
    expect(migrated.setTranslation).toBe(useReaderSettings.getState().setTranslation);
  });
});
