jest.mock('../../../api/client', () => ({ api: jest.fn() }));

import { coversLabel, parseTafsir, tafsirQueryKey } from '../../../api/tafsir';
import { splitScripts, tafsirBlocks } from '../tafsirBlocks';

describe('tafsirBlocks', () => {
  it('turns paragraphs and headings into blocks with styled runs', () => {
    const blocks = tafsirBlocks('<h2>The Meaning of Iman</h2><p>Ibn <b>Kathir</b> said, <i>see</i> &amp; more</p>');
    expect(blocks).toEqual([
      { kind: 'h', rtl: false, runs: [{ text: 'The Meaning of Iman' }] },
      {
        kind: 'p',
        rtl: false,
        runs: [{ text: 'Ibn ' }, { text: 'Kathir', bold: true }, { text: ' said, ' }, { text: 'see', italic: true }, { text: ' & more' }],
      },
    ]);
  });

  it('marks Arabic runs and makes mostly-Arabic paragraphs right to left', () => {
    const [mixed, arabic] = tafsirBlocks('<p>They believe (يُؤْمِنُونَ) in the unseen</p><p>الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ</p>');
    expect(mixed!.rtl).toBe(false);
    expect(mixed!.runs.map((r) => !!r.arabic)).toEqual([false, true, false]);
    expect(arabic!.rtl).toBe(true);
    expect(arabic!.runs).toEqual([{ text: 'الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ', arabic: true }]);
  });

  it('treats spans marked Arabic as Arabic', () => {
    const [b] = tafsirBlocks('<p>a <span lang="ar">x</span></p>');
    expect(b!.runs).toEqual([{ text: 'a ' }, { text: 'x', arabic: true, quranQuote: true }]);
  });

  it('numbers ordered lists, bullets unordered ones and keeps quotes', () => {
    const blocks = tafsirBlocks('<ol><li>one</li><li>two</li></ol><ul><li>x</li></ul><blockquote><p>q</p></blockquote>');
    expect(blocks.map((b) => [b.kind, b.bullet, b.runs[0]!.text])).toEqual([
      ['li', '1.', 'one'],
      ['li', '2.', 'two'],
      ['li', '•', 'x'],
      ['quote', undefined, 'q'],
    ]);
  });

  it('keeps bare text and drops empty paragraphs', () => {
    expect(tafsirBlocks('loose text<p> </p><br/>')).toEqual([{ kind: 'p', rtl: false, runs: [{ text: 'loose text' }] }]);
  });

  it('splits scripts with neutral characters joining the current run', () => {
    expect(splitScripts('a (ب) c')).toEqual([
      { text: 'a (', arabic: false },
      { text: 'ب) ', arabic: true },
      { text: 'c', arabic: false },
    ]);
  });
});

describe('tafsir api helpers', () => {
  it('parses a response and falls back to the asked ayah', () => {
    expect(parseTafsir({ source: 'S', covers: ['2:2', 'bad', '2:3'], html: '<p>x</p>' }, 'simple', '2:3')).toEqual({
      level: 'simple',
      source: 'S',
      verseKey: '2:3',
      covers: ['2:2', '2:3'],
      html: '<p>x</p>',
    });
    expect(parseTafsir(null, 'detailed', '1:1')).toMatchObject({ covers: ['1:1'], html: '', source: '' });
  });

  it('labels the covered range', () => {
    expect(coversLabel(['2:3'])).toEqual({ plural: false, text: '2:3' });
    expect(coversLabel(['2:2', '2:3', '2:4', '2:5'])).toEqual({ plural: true, text: '2:2–5' });
    expect(coversLabel(['2:286', '3:1'])).toEqual({ plural: true, text: '2:286–3:1' });
  });

  it('includes language in the tafsir query key', () => {
    expect(tafsirQueryKey('simple', '2:255', 'en')).not.toEqual(tafsirQueryKey('simple', '2:255', 'ur'));
  });
});
