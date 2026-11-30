/**
 * QCF V2 page-by-page guard. The fixture holds the measured width, in em, of every printed line on
 * all 604 pages: the sum of each word's glyph advance in that page's own font (p{n}.ttf), with the
 * word-to-line placement the app uses (feed line numbers plus parse.ts's one marker override).
 *
 * A printed Madinah line is justified to one measure, so a regular line far from ~15.6em means a
 * word sits on the wrong line. That is how the four mis-aligned words (and 84:21:7) were found:
 * lines of 17.1–18.2em followed by lines of 13.3–14.1em.
 */
import widths from './fixtures/qcf-line-widths.json';
import { fitQcfPageBox, QCF_REGULAR_LINE_EM, QCF_WIDE_PAGE_EM } from '../mushafLayout';
import { isMushafLineCentered } from '../MushafLines';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Row = [line: number, words: number, em: number];
const pages = widths as unknown as Record<string, Row[]>;
const COLUMN = 353;

const allRows = Object.entries(pages).flatMap(([page, rows]) =>
  rows.map(([line, words, em]) => ({ page: Number(page), line, words, em })),
);
const regular = allRows.filter((r) => !isMushafLineCentered(r.page, r.line));

describe('QCF V2 line widths, all 604 pages', () => {
  it('covers every page and the 8,820 printed lines', () => {
    expect(Object.keys(pages)).toHaveLength(604);
    expect(allRows).toHaveLength(8820);
  });

  it('keeps every regular line within the measure its page is fitted to', () => {
    const over = regular
      .filter((r) => r.em > (QCF_WIDE_PAGE_EM[r.page] ?? QCF_REGULAR_LINE_EM) + 0.005)
      .map((r) => `p${r.page} L${r.line} ${r.em}em`);
    expect(over).toEqual([]);
  });

  it('has no regular line shorter than 13.9em (a short line is centred, not stretched)', () => {
    const short = regular.filter((r) => r.em < 13.9).map((r) => `p${r.page} L${r.line} ${r.em}em`);
    expect(short).toEqual([]);
  });

  it('centres every line narrower than 13.8em', () => {
    const stretched = allRows
      .filter((r) => r.page > 2 && r.em < 13.8 && !isMushafLineCentered(r.page, r.line))
      .map((r) => `p${r.page} L${r.line} ${r.em}em`);
    expect(stretched).toEqual([]);
  });

  it('puts 99% of regular lines between 15.0em and 16.05em', () => {
    const inside = regular.filter((r) => r.em >= 15.0 && r.em <= 16.05).length;
    expect(inside / regular.length).toBeGreaterThan(0.99);
  });

  it('fits the widest line of every page inside the 98% column', () => {
    const tooWide: string[] = [];
    for (const [page, rows] of Object.entries(pages)) {
      const fit = fitQcfPageBox({
        pageNumber: Number(page),
        lines: rows.map(([line, words]) => ({
          key: `${page}:${line}`,
          words,
          centered: isMushafLineCentered(Number(page), line),
        })),
        availableWidth: COLUMN,
        maxFontSize: 36,
      });
      const widest = Math.max(...rows.map(([, , em]) => em));
      if (widest * fit.fontSize > COLUMN * 0.98 + 0.01) tooWide.push(`p${page}`);
    }
    expect(tooWide).toEqual([]);
  });
});
