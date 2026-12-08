import { MADANI_EDITION, pageForLocation } from '../../mushafEditions';
import { recitedForPage, startPageOf } from '../recitedPage';

describe('which pages of the scroll hear about the Recited ayah', () => {
  it('finds the page an ayah starts on from the bundled tables', () => {
    expect(startPageOf(MADANI_EDITION, '2:255')).toBe(pageForLocation(MADANI_EDITION, 2, 255));
    expect(startPageOf(MADANI_EDITION, null)).toBe(0);
    expect(startPageOf(MADANI_EDITION, 'nonsense')).toBe(0);
  });

  it('tells only its page and the next, so the other pages keep their props and skip a re-render', () => {
    expect(recitedForPage(42, 42, '2:255')).toBe('2:255');
    expect(recitedForPage(43, 42, '2:255')).toBe('2:255');
    expect(recitedForPage(41, 42, '2:255')).toBeNull();
    expect(recitedForPage(44, 42, '2:255')).toBeNull();
    expect(recitedForPage(1, 0, null)).toBeNull();
  });
});
