import { fonts } from '../../../theme/fonts';
import { useReaderSettings } from '../readerSettings';
import { arabicFace, SCRIPTS } from '../script';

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

  it('lists the two choices with their names', () => {
    expect(SCRIPTS).toEqual([
      { value: 'uthmani', label: 'Uthmani' },
      { value: 'indopak', label: 'IndoPak' },
    ]);
  });
});

describe('arabicFace', () => {
  it('names a loaded font for each script', () => {
    for (const script of ['uthmani', 'indopak'] as const) {
      expect(Object.keys(fonts)).toContain(arabicFace(script).family);
    }
  });

  it('uthmani is the Amiri Quran face at full size, indopak a Nastaliq face', () => {
    expect(arabicFace('uthmani')).toMatchObject({ family: 'AmiriQuran', sizeFactor: 1, lineRatio: 2.1 });
    expect(arabicFace('indopak').family).toBe('NotoNastaliqUrdu');
    expect(arabicFace('indopak').lineRatio).toBeGreaterThan(2.1);
  });
});
