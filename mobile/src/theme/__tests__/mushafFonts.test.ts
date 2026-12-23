import { readFileSync } from 'fs';
import { join } from 'path';
import { fonts } from '../fonts';
import { mushafFonts, readerLink } from '../mushafFonts';
import { arabicFace, mushafFace } from '../../features/reader/script';

const read = (file: string) => readFileSync(join(__dirname, '../../features/reader', file), 'utf8');
const named = (source: string) => Object.keys(fonts).filter((name) => source.includes(`'${name}'`));

describe('mushafFonts', () => {
  it.each(['uthmani', 'naskh', 'imlaei', 'indopak'] as const)('has the page face and the ribbon face of %s', (script) => {
    expect(mushafFonts(script)).toEqual(expect.arrayContaining([mushafFace(script).family, arabicFace(script).family, 'UthmanicHafs']));
  });

  it('adds the IndoPak face for a link that asks for the IndoPak print', () => {
    expect(mushafFonts('uthmani')).not.toContain('NotoNastaliqUrdu');
    expect(mushafFonts('uthmani', 'indopak16')).toContain('NotoNastaliqUrdu');
  });

  it('names only bundled fonts, once each', () => {
    const list = mushafFonts('naskh', 'indopak16');
    expect(new Set(list).size).toBe(list.length);
    for (const name of list) expect(fonts).toHaveProperty([name]);
  });

  // A face added to the paged Mushaf later must be waited for too.
  it.each(['MushafPager.tsx', 'SurahBanner.tsx', 'SurahHeader.tsx', 'surahNameGlyph.ts', 'MeaningRibbon.tsx', 'ReaderShell.tsx'])(
    'covers every face %s names',
    (file) => {
      expect(mushafFonts('uthmani')).toEqual(expect.arrayContaining(named(read(file))));
    },
  );
});

it('covers every face MushafLines.tsx names, each under the script that draws it', () => {
  const all = (['uthmani', 'naskh', 'imlaei', 'indopak'] as const).flatMap((s) => mushafFonts(s));
  expect(all).toEqual(expect.arrayContaining(named(read('MushafLines.tsx'))));
});

describe('readerLink', () => {
  it('knows a link into the reader', () => {
    expect(readerLink('/reader/2', '?page=50')).toEqual({ print: undefined });
    expect(readerLink('/reader/2/', '?print=indopak16')).toEqual({ print: 'indopak16' });
  });
  it.each(['/', '/read', '/reader/settings', '/reader/word', '/today'])('leaves %s to the other screens', (path) => {
    expect(readerLink(path, '')).toBeNull();
  });
});
