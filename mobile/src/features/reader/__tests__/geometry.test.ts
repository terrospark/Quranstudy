import { FONT_SCALE_MAX, FONT_SCALE_MIN, FONT_SCALE_STEP } from '../readerSettings';
import { wordGeometry } from '../geometry';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('wordGeometry', () => {
  it('a cell is the Arabic line, two gloss lines and 8 pt of padding', () => {
    expect(wordGeometry(1).cellHeight).toBeCloseTo(27 * 2.1 + 32 + 8);
    expect(wordGeometry(1).glossMaxWidth).toBe(110);
  });

  it('the Arabic line is 2.1 times the scaled font', () => {
    expect(wordGeometry(1.6).arabicFont).toBeCloseTo(27 * 1.6);
    expect(wordGeometry(1.6).arabicLine).toBeCloseTo(27 * 1.6 * 2.1);
  });

  it('grows with every step of the text-size control', () => {
    let last = 0;
    for (let s = FONT_SCALE_MIN; s <= FONT_SCALE_MAX + 1e-9; s += FONT_SCALE_STEP) {
      const h = wordGeometry(s).cellHeight;
      expect(h).toBeGreaterThan(last);
      last = h;
    }
  });
});
