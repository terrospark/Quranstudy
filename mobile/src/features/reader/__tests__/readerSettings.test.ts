import { mergeReaderSettings, useReaderSettings } from '../readerSettings';
import { READER_TRANSLATIONS } from '../translations';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('reader settings persistence defaults', () => {
  it('offers Hausa and no Urdu translations', () => {
    expect(READER_TRANSLATIONS).toContainEqual({ id: 115, name: 'Abubakar Mahmood Jummi', language: 'ha' });
    expect(READER_TRANSLATIONS.map(({ id }) => id)).toEqual([20, 85, 84, 19, 22, 203, 115]);
  });
  it('starts with the reader defaults for the new preferences', () => {
    expect(useReaderSettings.getState()).toMatchObject({
      showWordMeanings: true,
      tajweed: false,
      translationId: 20,
      translationScale: 1,
      readerStyle: 'classic',
      keepScreenOn: false,
      layout: 'wordByWord',
      edition: 'madinah-print',
      highlightStyle: 'box',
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
      tajweed: false,
      translationScale: 1,
      readerStyle: 'classic',
      keepScreenOn: false,
      layout: 'wordByWord',
      edition: 'madinah-print',
      highlightStyle: 'box',
    });
    expect(migrated.setTranslation).toBe(useReaderSettings.getState().setTranslation);
  });

  it('falls back to Uthmani and Saheeh International for unknown persisted choices', () => {
    const merged = mergeReaderSettings({ script: 'unknown', translationId: 234, layout: 'columns', edition: 'other', highlightStyle: 'pulse' }, useReaderSettings.getState());
    expect(merged.script).toBe('uthmani');
    expect(merged.translationId).toBe(20);
    expect(merged.layout).toBe('wordByWord');
    expect(merged.edition).toBe('madinah-print');
    expect(merged.highlightStyle).toBe('box');
  });

  it('persists the selected Mushaf edition without changing the layout choice', () => {
    useReaderSettings.getState().setLayout('mushaf');
    useReaderSettings.getState().setEdition('typeset');
    expect(useReaderSettings.getState()).toMatchObject({ layout: 'mushaf', edition: 'typeset' });
  });
});

describe('glow colour', () => {
  it('falls back to the page colour for unknown saved values', () => {
    const { mergeReaderSettings, useReaderSettings: store } = jest.requireActual('../readerSettings');
    const current = store.getState();
    expect(mergeReaderSettings({ glowColour: 'neon' }, current).glowColour).toBe('accent');
    expect(mergeReaderSettings({ glowColour: 'rose' }, current).glowColour).toBe('rose');
  });
});
