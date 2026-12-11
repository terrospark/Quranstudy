import { HIDDEN, inMvp, type MvpFeature } from '../mvp';

const ALL: MvpFeature[] = ['journey', 'search', 'family', 'quranLock', 'algorithmLab'];

describe('inMvp', () => {
  it.each(ALL)('leaves %s out of the MVP', (feature) => {
    expect(inMvp(feature)).toBe(false);
  });

  it('hides exactly the five features', () => {
    expect([...HIDDEN].sort()).toEqual([...ALL].sort());
  });

  it('keeps reciting aloud in the MVP', () => {
    expect(inMvp('recite')).toBe(true);
  });
});
