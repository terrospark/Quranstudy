import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SurahBanner, bannerPlace } from '../SurahBanner';
import { getMushafStyle } from '../mushafStyles';

const style = getMushafStyle('green');
const marks = (id: string) => screen.queryAllByTestId(id, { includeHiddenElements: true });

describe('surah banner revelation mark', () => {
  it('reads the place whatever its case and ignores anything else', () => {
    expect(bannerPlace('madinah')).toBe('madinah');
    expect(bannerPlace('Makkah')).toBe('makkah');
    expect(bannerPlace('')).toBeNull();
    expect(bannerPlace(undefined)).toBeNull();
  });

  it.each(['madinah', 'makkah'] as const)('draws the %s mark at both ends', async (place) => {
    await render(<SurahBanner name="سُورَةُ البقرة" height={38} style={style} revelationPlace={place} />);
    expect(marks(`banner-mark-${place}`)).toHaveLength(2);
    expect(marks('banner-mark-plain')).toHaveLength(0);
  });

  it('draws the plain star when the place is not known', async () => {
    await render(<SurahBanner name="سُورَةُ البقرة" height={38} style={style} />);
    expect(marks('banner-mark-plain')).toHaveLength(2);
  });
});
