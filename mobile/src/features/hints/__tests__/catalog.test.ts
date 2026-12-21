import { copy } from '../../../copy';
import { shellText } from '../../reader/text/shell';
import { HINTS, hintText } from '../catalog';

describe('catalog', () => {
  it('lists the hints in the order a person meets them', () => {
    expect(HINTS.map((h) => h.id)).toEqual([
      'reader.ayah', 'reader.listen', 'reader.mode', 'reader.surah', 'reader.page', 'reader.voice',
      'tafsir.size', 'practice.word',
    ]);
  });

  it('reads the existing texts', () => {
    const tips = shellText.tips;
    expect(hintText('reader.ayah')).toEqual(tips[0]);
    expect(hintText('reader.voice')).toEqual(tips[5]);
    expect(hintText('tafsir.size')).toEqual({ body: copy.tafsirTip });
    expect(hintText('practice.word')).toEqual({ body: copy.practiceTip });
  });

  it('anchors only play, panel and mic', () => {
    expect(HINTS.filter((h) => h.anchor).map((h) => [h.id, h.anchor])).toEqual([
      ['reader.listen', 'play'], ['reader.page', 'panel'], ['reader.voice', 'mic'],
    ]);
  });
});
