import { describe, expect, it } from '@jest/globals';
import { FONT_SCALE_MAX, FONT_SCALE_MIN } from '../readerSettings';
import { pinchedTextSize } from '../usePinchTextSize';

describe('pinching the word-by-word text', () => {
  it('sizes the text by how far the fingers spread, to any percent', () => {
    expect(pinchedTextSize(1, 1.23)).toBe(1.23);
    expect(pinchedTextSize(1.2, 1.1)).toBe(1.32);
    expect(pinchedTextSize(1.2, 0.8)).toBe(0.96);
  });

  it('stops at the smallest and largest sizes', () => {
    expect(pinchedTextSize(1, 0.2)).toBe(FONT_SCALE_MIN);
    expect(pinchedTextSize(1.5, 3)).toBe(FONT_SCALE_MAX);
  });
});
