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

describe('inMvp with the child-lock flag', () => {
  const saved = process.env.EXPO_PUBLIC_QURAN_LOCK_CHILD;
  afterEach(() => {
    if (saved === undefined) delete process.env.EXPO_PUBLIC_QURAN_LOCK_CHILD;
    else process.env.EXPO_PUBLIC_QURAN_LOCK_CHILD = saved;
  });

  function load(flag: string | undefined) {
    if (flag === undefined) delete process.env.EXPO_PUBLIC_QURAN_LOCK_CHILD;
    else process.env.EXPO_PUBLIC_QURAN_LOCK_CHILD = flag;
    let m!: typeof import('../mvp');
    jest.isolateModules(() => {
      m = jest.requireActual<typeof import('../mvp')>('../mvp');
    });
    return m;
  }

  it('keeps family, quranLock and journey out with the flag off', () => {
    const { inMvp: mvp } = load(undefined);
    expect(mvp('family')).toBe(false);
    expect(mvp('quranLock')).toBe(false);
    expect(mvp('journey')).toBe(false);
  });

  it('brings back only family and quranLock with the flag on', () => {
    const { inMvp: mvp } = load('1');
    expect(mvp('family')).toBe(true);
    expect(mvp('quranLock')).toBe(true);
    expect(mvp('journey')).toBe(false);
    expect(mvp('search')).toBe(false);
    expect(mvp('algorithmLab')).toBe(false);
  });
});
