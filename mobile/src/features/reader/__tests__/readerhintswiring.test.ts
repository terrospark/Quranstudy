import { hintDid, resetAllHints, useHints, type HintId } from '../../hints';
import { HINT_CONTROL, readerEligibleHints, readerQuiet, recordFirst, tipsMayStart } from '../readerHints';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const base = { rail: false, scrollSurface: false, voiceReady: true };

describe('readerEligibleHints', () => {
  it('offers all six on the dock layout of a paged surface', () => {
    expect(readerEligibleHints(base)).toEqual([
      'reader.ayah',
      'reader.listen',
      'reader.mode',
      'reader.surah',
      'reader.page',
      'reader.voice',
    ]);
  });

  it('drops the page hint on the rail, which has no page panel button', () => {
    const ids = readerEligibleHints({ ...base, rail: true });
    expect(ids).not.toContain('reader.page');
    expect(ids).toContain('reader.listen');
    expect(ids).toContain('reader.voice');
  });

  it('drops the voice hint without voice commands', () => {
    expect(readerEligibleHints({ ...base, voiceReady: false })).not.toContain('reader.voice');
  });

  it('drops the surah hint on the scroll surface, which has its own pill', () => {
    const ids = readerEligibleHints({ ...base, scrollSurface: true });
    expect(ids).not.toContain('reader.surah');
    expect(ids).toContain('reader.mode');
  });
});

describe('readerQuiet', () => {
  const calm = {
    busy: false,
    chooserVisible: false,
    optionsOpen: false,
    voiceOpen: false,
    panelOpen: false,
    selected: false,
    wordOpen: false,
    revealed: true,
    loading: false,
    playing: false,
    focused: true,
    ayatShown: true,
  };

  it('is true only when nothing holds it back', () => {
    expect(readerQuiet(calm)).toBe(true);
  });

  it.each(Object.keys(calm).filter((k) => k !== 'revealed' && k !== 'focused' && k !== 'ayatShown'))('is false when %s', (key) => {
    expect(readerQuiet({ ...calm, [key]: true })).toBe(false);
  });

  it('is false while another screen covers the Reader', () => {
    expect(readerQuiet({ ...calm, focused: false })).toBe(false);
  });

  it('is false until the ayat are on the screen', () => {
    expect(readerQuiet({ ...calm, ayatShown: false })).toBe(false);
  });

  it('is false while the controls are hidden', () => {
    expect(readerQuiet({ ...calm, revealed: false })).toBe(false);
  });
});

describe('tipsMayStart', () => {
  const small = { height: 568, study: true, started: false, screenReader: false };

  it('waits on a short screen until the Learner has scrolled or paused', () => {
    expect(tipsMayStart(small)).toBe(false);
    expect(tipsMayStart({ ...small, started: true })).toBe(true);
  });

  it('never waits on a tall screen, outside Study, or with a screen reader', () => {
    expect(tipsMayStart({ ...small, height: 600 })).toBe(true);
    expect(tipsMayStart({ ...small, study: false })).toBe(true);
    expect(tipsMayStart({ ...small, screenReader: true })).toBe(true);
  });
});

describe('HINT_CONTROL', () => {
  it('points each dock hint at its own control', () => {
    expect(HINT_CONTROL).toEqual({ 'reader.listen': 'play', 'reader.page': 'panel', 'reader.voice': 'mic' });
  });
});

describe('recordFirst', () => {
  beforeEach(() => resetAllHints());

  it.each<HintId>(['reader.listen', 'reader.page', 'reader.voice'])('records %s before the action runs', (id) => {
    const seenDone: boolean[] = [];
    const action = jest.fn(() => {
      seenDone.push(useHints.getState().done.includes(id));
    });
    recordFirst(id, action)();
    expect(action).toHaveBeenCalledTimes(1);
    expect(seenDone).toEqual([true]);
  });

  it('records only its own id', () => {
    recordFirst('reader.page', () => {})();
    expect(useHints.getState().done).toEqual(['reader.page']);
    hintDid('reader.voice');
  });

  it('passes the result through', () => {
    expect(recordFirst('reader.listen', () => 7)()).toBe(7);
  });
});
