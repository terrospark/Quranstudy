import { fonts } from '../../../theme/fonts';
import { useReaderSettings } from '../readerSettings';
import { arabicFace, mushafFace, SCRIPTS, wordText } from '../script';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('the script setting', () => {
  beforeEach(() => useReaderSettings.setState({ script: 'uthmani' }));

  it('starts on Uthmani and changes with setScript', () => {
    expect(useReaderSettings.getState().script).toBe('uthmani');
    useReaderSettings.getState().setScript('indopak');
    expect(useReaderSettings.getState().script).toBe('indopak');
  });

  it('lists the four choices with their names and descriptions', () => {
    expect(SCRIPTS).toEqual([
      { value: 'uthmani', label: 'Uthmani', description: 'Uthmani script in Amiri Quran', preview: 'بِسْمِ ٱللَّهِ' },
      { value: 'naskh', label: 'Naskh', description: 'Same Uthmani text in Scheherazade New, a clearer book face', preview: 'بِسْمِ ٱللَّهِ' },
      { value: 'imlaei', label: 'Modern spelling', description: 'Everyday Arabic spelling in Scheherazade New', preview: 'بِسْمِ اللَّهِ' },
      { value: 'indopak', label: 'IndoPak', description: 'IndoPak Quran spelling in a Nastaliq face', preview: 'بِسۡمِ اللَّهِ' },
    ]);
  });

  it('selects the spelling for each script and falls back to Uthmani', () => {
    const word = { textUthmani: 'لَآ', textImlaei: 'لَا', textIndopak: 'لَاۤ' };
    expect(wordText(word, 'uthmani')).toBe('لَآ');
    expect(wordText(word, 'naskh')).toBe('لَآ');
    expect(wordText(word, 'imlaei')).toBe('لَا');
    expect(wordText(word, 'indopak')).toBe('لَاۤ');
    expect(wordText({ textUthmani: 'لَآ' }, 'imlaei')).toBe('لَآ');
    expect(wordText({ textUthmani: 'لَآ' }, 'indopak')).toBe('لَآ');
  });
});

describe('arabicFace', () => {
  it('names a loaded font for each script', () => {
    for (const script of ['uthmani', 'naskh', 'imlaei', 'indopak'] as const) {
      expect(Object.keys(fonts)).toContain(arabicFace(script).family);
    }
  });

  it('uthmani is the Amiri Quran face at full size, indopak a Nastaliq face', () => {
    expect(arabicFace('uthmani')).toMatchObject({ family: 'AmiriQuran', sizeFactor: 1, lineRatio: 2.1 });
    expect(arabicFace('naskh')).toMatchObject({ family: 'ScheherazadeNew', sizeFactor: 1, lineRatio: 2.2 });
    expect(arabicFace('imlaei')).toMatchObject({ family: 'ScheherazadeNew', sizeFactor: 1, lineRatio: 2.2 });
    expect(arabicFace('indopak').family).toBe('NotoNastaliqUrdu');
    expect(arabicFace('indopak').lineRatio).toBeGreaterThan(2.1);
  });

  it('gives every script a 15-line Mushaf face that fits the page block cleanly', () => {
    expect(mushafFace('uthmani')).toMatchObject({ family: 'UthmanicHafs', lineRatio: 1.35 });
    expect(mushafFace('naskh')).toMatchObject({ family: 'ScheherazadeNew', lineRatio: 1.48 });
    expect(mushafFace('imlaei')).toMatchObject({ family: 'ScheherazadeNew', lineRatio: 1.48 });
    expect(mushafFace('indopak')).toMatchObject({ family: 'NotoNastaliqUrdu', lineRatio: 1.72 });
  });
});
