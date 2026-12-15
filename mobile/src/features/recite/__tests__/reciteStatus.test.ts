import { copy } from '../../../copy';
import type { ReciteMark } from '../reciteMarks';
import { canPeekAt, reciteStatusLine } from '../reciteStatus';
import { localDay, passageIdOf, recitedTodayFor, useRecitedToday } from '../recitedToday';
import type { ReciteView, ReciteWord, ReciteWordState } from '../useReciteSession';

const word = (ayah: number, state: ReciteWordState): ReciteWord => ({
  key: `${ayah}-${Math.random()}`,
  text: 'x',
  ayah,
  state,
  slipped: false,
  paused: false,
  corrected: false,
});
const v = (over: Partial<Pick<ReciteView, 'listening' | 'complete' | 'stopNote' | 'said' | 'tries'>> = {}) => ({
  listening: false,
  complete: false,
  stopNote: null,
  said: 0,
  tries: 0,
  ...over,
});

describe('reciteStatusLine', () => {
  it('before starting, and paused after some words', () => {
    expect(reciteStatusLine(v(), [word(8, 'current')], [])).toBe(copy.reciteReady);
    expect(reciteStatusLine(v({ said: 1 }), [word(8, 'said'), word(8, 'current')], [])).toBe(copy.recitePaused);
  });

  it('names the ayah while listening, and the join between ayat', () => {
    const words = [word(8, 'said'), word(9, 'current')];
    expect(reciteStatusLine(v({ listening: true }), [word(8, 'current')], [])).toBe(copy.reciteListeningAyah(8));
    expect(reciteStatusLine(v({ listening: true, said: 1 }), words, [])).toBe(copy.reciteJoining(8, 9));
  });

  it('a wrong word asks again, gently, and the reciter is named when it speaks', () => {
    expect(reciteStatusLine(v({ listening: true, tries: 1 }), [word(8, 'retry')], [])).toBe(copy.reciteNotQuite);
    expect(reciteStatusLine(v({ listening: true, tries: 2 }), [word(8, 'retry')], [])).toBe(copy.reciteOnceMore);
    expect(reciteStatusLine(v({ listening: true, tries: 3 }), [word(8, 'correcting')], [])).toBe(copy.reciteListen);
  });

  it('when finished, counts what happened, or says nothing was missed', () => {
    const words = [word(8, 'said'), word(8, 'said')];
    expect(reciteStatusLine(v({ complete: true, said: 2 }), words, [])).toBe(copy.reciteDoneClean);
    const marks: ReciteMark[] = [
      { index: 0, kind: 'pause' },
      { index: 1, kind: 'peek' },
    ];
    expect(reciteStatusLine(v({ complete: true, said: 2 }), words, marks)).toBe(copy.reciteDoneCounts(1, 0, 1, 0));
  });

  it('says why listening stopped', () => {
    expect(reciteStatusLine(v({ stopNote: 'quiet', said: 1 }), [word(8, 'said'), word(8, 'current')], [])).toBe(copy.reciteStarQuiet);
  });
});

describe('canPeekAt', () => {
  it('only while paused or stuck, never before starting or once finished', () => {
    expect(canPeekAt(v(), [word(8, 'current')])).toBe(false);
    expect(canPeekAt(v({ said: 1 }), [word(8, 'said'), word(8, 'current')])).toBe(true);
    expect(canPeekAt(v({ said: 1, listening: true }), [word(8, 'said'), word(8, 'current')])).toBe(false);
    expect(canPeekAt(v({ listening: true }), [word(8, 'retry')])).toBe(true);
    expect(canPeekAt(v({ complete: true, said: 1 }), [word(8, 'said')])).toBe(false);
  });
});

describe('recitedToday', () => {
  const passage = { chapter: 2, from: 8, to: 12 };
  it('keeps the result for the same passage on the same day only', () => {
    const now = new Date(2026, 11, 6, 20, 0);
    useRecitedToday.getState().save({ passageId: passageIdOf(passage), marks: [], total: 51, ayahStarts: [0] }, now);
    const last = useRecitedToday.getState().last;
    expect(last?.date).toBe(localDay(now));
    expect(recitedTodayFor(last, passage, now)?.total).toBe(51);
    expect(recitedTodayFor(last, { ...passage, to: 13 }, now)).toBeNull();
    expect(recitedTodayFor(last, passage, new Date(2026, 11, 7, 0, 1))).toBeNull();
  });
});
