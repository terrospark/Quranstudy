import { PixelRatio } from 'react-native';
import { swiftFont } from '../type';
import { currentLanguage } from '../../../i18n/store';

jest.mock('../../../i18n/store', () => ({ currentLanguage: jest.fn(() => 'ha') }));

const params = (m: unknown) => (m as { params: [Record<string, unknown>] }).params[0];

describe('swiftFont', () => {
  beforeEach(() => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1);
  });
  afterEach(() => jest.restoreAllMocks());

  it('uses the system font with a weight for UI tokens', () => {
    expect(params(swiftFont('ui', 17))).toEqual({ size: 17, weight: 'regular' });
    expect(params(swiftFont('uiMedium', 13))).toEqual({ size: 13, weight: 'medium' });
    expect(params(swiftFont('uiSemiBold', 17))).toEqual({ size: 17, weight: 'semibold' });
  });

  it('draws the display token as system semibold', () => {
    expect(params(swiftFont('display', 22))).toEqual({ size: 22, weight: 'semibold' });
  });

  it('keeps the reading serif family', () => {
    expect(params(swiftFont('reading', 17))).toEqual({ family: 'CrimsonPro-Regular', size: 17 });
    expect(params(swiftFont('readingBold', 17))).toEqual({ family: 'CrimsonPro-SemiBold', size: 17 });
  });
});

it('falls back to the system font when the serif cannot draw the text', () => {
  expect(JSON.stringify(swiftFont('reading', 18, 'ɗaya'))).not.toContain('CrimsonPro');
  expect(JSON.stringify(swiftFont('reading', 18, 'one'))).toContain('CrimsonPro-Regular');
});

it('uses the prototype faces in English', () => {
  (currentLanguage as jest.Mock).mockReturnValue('en');
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1);
  expect(params(swiftFont('ui', 17))).toEqual({ family: 'InstrumentSans-Regular', size: 17 });
  expect(params(swiftFont('uiSemiBold', 15))).toEqual({ family: 'InstrumentSans-SemiBold', size: 15 });
  expect(params(swiftFont('display', 28))).toEqual({ family: 'BricolageGrotesque-Bold', size: 28 });
  expect(params(swiftFont('ui', 17, 'Ɗahiru'))).toEqual({ size: 17, weight: 'regular' });
  (currentLanguage as jest.Mock).mockReturnValue('ha');
});
