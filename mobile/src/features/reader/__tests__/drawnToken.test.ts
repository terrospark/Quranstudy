import { drawnToken, nastaliqText, uthmanicHafsText, type MushafToken } from '../MushafLines';
import { mushafWidth } from '../mushafWidths';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const token = (text: string, marker = false): MushafToken => ({
  key: 'k', word: { textTajweed: undefined } as never, verseKey: '1:1', verseNumber: 1, marker, text, sequence: 1,
});

describe('drawnToken — layout measures what is drawn', () => {
  it('ayah medallions are always drawn and measured in UthmanicHafs, whatever the script', () => {
    for (const family of ['UthmanicHafs', 'ScheherazadeNew', 'NotoNastaliqUrdu']) {
      const drawn = drawnToken(token('۝١٢', true), false, family);
      expect(drawn.family).toBe('UthmanicHafs');
      expect(drawn.text).toBe(uthmanicHafsText('۝١٢', true));
      expect(mushafWidth(drawn.family, drawn.text)).toBeGreaterThan(0);
    }
  });

  it('IndoPak words are measured after the same normalisation that draws them', () => {
    const raw = 'ٱلۡعَٰلَمِينَ';
    const drawn = drawnToken(token(raw), false, 'NotoNastaliqUrdu');
    expect(drawn.family).toBe('NotoNastaliqUrdu');
    expect(drawn.text).toBe(nastaliqText(raw));
  });

  it('plain words keep their own family and text', () => {
    const drawn = drawnToken(token('بِسۡمِ'), false, 'ScheherazadeNew');
    expect(drawn).toEqual({ family: 'ScheherazadeNew', text: 'بِسۡمِ' });
  });
});
