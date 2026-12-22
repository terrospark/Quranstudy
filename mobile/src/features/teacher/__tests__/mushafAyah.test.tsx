import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { Verse } from '../../../api/types';
import { useStudyGlyph } from '../../reader/studyGlyph';
import { joined, MushafAyah, MushafWordText, wordsOnly } from '../MushafAyah';

jest.mock('../../reader/studyGlyph', () => ({ useStudyGlyph: jest.fn() }));

// Stand-in strings, not Quran: the component must draw whatever was fetched.
const word = (ayah: number, position: number, charType = 'word') => ({
  position,
  location: `1:${ayah}:${position}`,
  charType,
  textUthmani: `w${ayah}.${position}`,
  codeV2: `g${ayah}.${position}`,
  v2Page: 1,
});
const ayah = (n: number, words = [word(n, 1), word(n, 2), word(n, 3, 'end')]) =>
  ({ verseKey: `1:${n}`, textUthmani: `text ${n}`, words }) as unknown as Verse;
const style = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);

beforeEach(() => (useStudyGlyph as jest.Mock).mockReturnValue(null));

describe('the face of a Quran word', () => {
  it('is the page glyph once that page is on the phone, and the word itself is what is spoken', async () => {
    (useStudyGlyph as jest.Mock).mockImplementation((w: { codeV2: string }) => ({ family: 'QCF_P001', text: w.codeV2 }));
    await render(<MushafAyah verse={ayah(2)} />);
    expect(style('g2.1').fontFamily).toBe('QCF_P001');
    expect(screen.getByLabelText('w2.1')).toBeTruthy();
    expect(screen.queryByLabelText('g2.1')).toBeNull();
  });

  it('is the bundled Hafs face with the same text until then', async () => {
    await render(<MushafAyah verse={ayah(2)} />);
    expect(style('w2.1').fontFamily).toBe('UthmanicHafs');
  });

  it('falls back to the whole ayah as text when its words did not come', async () => {
    await render(<MushafAyah verse={ayah(2, [])} />);
    expect(style('text 2').fontFamily).toBe('UthmanicHafs');
  });

  it('says nothing itself when what holds the word already speaks it', async () => {
    await render(<MushafWordText word={word(2, 1) as never} size={20} color="black" accessibilityLabel={null} />);
    expect(screen.queryByLabelText('w2.1')).toBeNull();
  });
});

describe('an ayah in a row', () => {
  it('is read as one piece when asked', async () => {
    await render(<MushafAyah verse={ayah(2)} asOne />);
    expect(screen.getByLabelText('text 2')).toBeTruthy();
    expect(screen.queryByLabelText('w2.1')).toBeNull();
  });

  it('shows one line only as a preview, and every line otherwise', async () => {
    const view = await render(<MushafAyah verse={ayah(2)} size={20} maxScale={1} oneLine />);
    const box = () => StyleSheet.flatten(screen.getByTestId('mushaf-ayah-1:2').props.style);
    expect(box()).toMatchObject({ height: 41, rowGap: 20, overflow: 'hidden' });
    await view.rerender(<MushafAyah verse={ayah(2)} size={20} maxScale={1} />);
    expect(box().height).toBeUndefined();
  });

  it('can leave out the end marker without changing a word', () => {
    expect(wordsOnly(ayah(2)).words.map((w) => w.textUthmani)).toEqual(['w2.1', 'w2.2']);
  });
});

describe('several ayat as one passage', () => {
  it('keeps every word in order', () => {
    const passage = joined([ayah(3), ayah(4)])!;
    expect(passage.words.map((w) => w.textUthmani)).toEqual(['w3.1', 'w3.2', 'w3.3', 'w4.1', 'w4.2', 'w4.3']);
    expect(passage.textUthmani).toBe('text 3 text 4');
  });

  it('waits until all of them are here', () => {
    expect(joined([])).toBeUndefined();
    expect(joined([ayah(3), undefined])).toBeUndefined();
  });

  it('never skips an ayah that came without its words', () => {
    const passage = joined([ayah(3), ayah(4, [])])!;
    expect(passage.words).toEqual([]);
    expect(passage.textUthmani).toBe('text 3 text 4');
  });
});
