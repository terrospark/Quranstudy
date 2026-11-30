import { contrast } from '../../../theme/contrast';
import { GLOW_HEX, readableOn } from '../highlight';

describe('readableOn', () => {
  it('keeps a colour that already reads', () => {
    expect(readableOn('#000000', '#FFFFFF')).toBe('#000000');
  });

  it.each(Object.entries(GLOW_HEX))('%s reaches 3:1 on light and dark pages', (_name, hex) => {
    for (const bg of ['#FFFFFF', '#F6EFDF', '#121212', '#000000']) {
      expect(contrast(readableOn(hex, bg), bg)).toBeGreaterThanOrEqual(2.99);
    }
  });
});
