import { ARABIC_SIZES, DEFAULT_TEXT_SIZE, isTextSize, nextTextSize, textScale } from '../textSize';

describe('the text sizes of a dhikr page', () => {
  it('sets the Arabic at 22, 26 and 32 points, with 26 the size the page has always had', () => {
    expect(ARABIC_SIZES).toEqual({ small: 22, medium: 26, large: 32 });
    expect(DEFAULT_TEXT_SIZE).toBe('medium');
  });

  it('scales everything else against the default', () => {
    expect(textScale('medium')).toBe(1);
    expect(textScale('small')).toBeCloseTo(22 / 26);
    expect(textScale('large')).toBeCloseTo(32 / 26);
  });

  it('cycles small → medium → large → small', () => {
    expect(nextTextSize('small')).toBe('medium');
    expect(nextTextSize('medium')).toBe('large');
    expect(nextTextSize('large')).toBe('small');
  });

  it('knows a size from anything else', () => {
    expect(isTextSize('large')).toBe(true);
    for (const v of ['huge', '', null, undefined, 26, {}]) expect(isTextSize(v)).toBe(false);
  });
});
