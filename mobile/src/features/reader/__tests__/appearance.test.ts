import { readerAppearance } from '../appearance';
import { READER_VISUAL_DEFAULTS, useReaderSettings } from '../readerSettings';

beforeEach(() => useReaderSettings.setState({ ...READER_VISUAL_DEFAULTS }));

describe('reader appearance', () => {
  it('carries the settings a tile draws with, and nothing else', () => {
    useReaderSettings.setState({ fontScale: 1.3, script: 'indopak', tajweed: true, recallMode: true });
    expect(readerAppearance(useReaderSettings.getState())).toEqual({
      fontScale: 1.3,
      translationScale: 1,
      script: 'indopak',
      tajweed: true,
      mushafGlyphs: true,
      readerStyle: 'classic',
      highlightStyle: 'glow',
      showTranslation: true,
      showWordMeanings: true,
      showTransliteration: false,
      recallMode: true,
      recallHide: 'meaning',
      pronounceOnTap: false,
    });
  });

  it('is unchanged by settings a tile does not draw with', () => {
    const before = readerAppearance(useReaderSettings.getState());
    useReaderSettings.setState({ keepScreenOn: true, layout: 'mushaf', translationId: 85 });
    expect(readerAppearance(useReaderSettings.getState())).toEqual(before);
  });
});
