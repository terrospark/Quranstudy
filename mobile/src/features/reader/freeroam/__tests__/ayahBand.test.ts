import { ayahBand } from '../ayahBand';

const lines = [['2:1'], ['2:1', '2:2'], ['2:2'], ['2:2'], ['2:2', '2:3'], ['2:3']];

describe('ayahBand', () => {
  it('spans every line the ayah touches, from a tap on a middle one', () => {
    // 2:2 runs over lines 1 to 4; a tap on line 2 at y 300, lines 40 apart.
    expect(ayahBand(lines, 2, '2:2', 40, 300)).toEqual({ top: 300 - 1.5 * 40, bottom: 300 + 2.5 * 40 });
  });

  it('is one line high for an ayah on a single line', () => {
    expect(ayahBand([['1:1'], ['1:2'], ['1:3']], 1, '1:2', 50, 200)).toEqual({ top: 175, bottom: 225 });
  });

  it('stops at the edges of the page', () => {
    expect(ayahBand(lines, 0, '2:1', 40, 100)).toEqual({ top: 80, bottom: 160 });
    expect(ayahBand(lines, 5, '2:3', 40, 500)).toEqual({ top: 440, bottom: 520 });
  });
});
