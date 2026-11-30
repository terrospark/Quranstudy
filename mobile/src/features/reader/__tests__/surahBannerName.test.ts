import names from './fixtures/surah-banner-name-widths.json';
import { estimateNameEm, textRoom } from '../SurahBanner';

const widths = names as unknown as [string, number][];
const base = (n: string) => n.replace(/[ً-ٰٟ]/g, '').length;

describe('surah banner name sizing', () => {
  it('covers all 114 surah names', () => expect(widths).toHaveLength(114));

  it('estimate is never below the measured UthmanicHafs width of any name', () => {
    for (const [name, em] of widths) expect(estimateNameEm(base(name))).toBeGreaterThanOrEqual(em);
  });

  it('every name fits the cartouche at the size the banner would choose, with 3% shaping drift', () => {
    for (const hasChevron of [false, true]) {
      for (const [name, em] of widths) {
        const size = Math.floor(textRoom(hasChevron) / estimateNameEm(base(name)));
        expect(em * size * 1.03).toBeLessThanOrEqual(textRoom(hasChevron));
      }
    }
  });
});
