import {
  ayahPosition,
  followedVerseKey,
  positionNear,
  recitedAmong,
  recitedVerseKey,
  saidWord,
  type RecitationState,
} from '../recitation';

const state = (over: Partial<RecitationState> = {}): RecitationState => ({
  verseKey: '2:5',
  word: 3,
  phase: 'recitation',
  playing: true,
  cursor: { ayahRep: 2 },
  ...over,
});

describe('the Recited ayah', () => {
  it('is the ayah being said', () => {
    expect(recitedVerseKey(state(), true)).toBe('2:5');
  });

  it.each([
    ['playback is paused', state({ playing: false }), true],
    ['the basmala is playing', state({ phase: 'bismillah' }), true],
    ['the Learner turned following off, or the recording is untimed', state(), false],
    ['nothing is loaded', state({ verseKey: null }), true],
  ])('is nobody when %s', (_why, s, follows) => {
    expect(recitedVerseKey(s, follows)).toBeNull();
  });

  it('stays lit through the spoken translation of the ayah', () => {
    expect(recitedVerseKey(state({ phase: 'translation' }), true)).toBe('2:5');
  });

  it('is found among a line\'s ayahs, and only there', () => {
    expect(recitedAmong(state(), true, ['2:4', '2:5'])).toBe('2:5');
    expect(recitedAmong(state(), true, ['2:6', '2:7'])).toBeNull();
    expect(recitedAmong(state({ playing: false }), true, ['2:5'])).toBeNull();
  });
});

describe('the ayah a page turns to', () => {
  it('includes the basmala, so the page is there before the first ayah starts', () => {
    expect(followedVerseKey(state({ phase: 'bismillah', verseKey: '3:1' }), true)).toBe('3:1');
  });

  it('is nothing when paused or not following', () => {
    expect(followedVerseKey(state({ playing: false }), true)).toBeNull();
    expect(followedVerseKey(state(), false)).toBeNull();
  });
});

describe('the recitation position', () => {
  it('stays on its ayah while paused, so word by word shows where play resumes', () => {
    expect(ayahPosition(state({ playing: false, word: null }), '2:5')).toEqual({
      here: true,
      playing: false,
      word: null,
      ayahRep: 2,
    });
  });

  it('gives the word and repeat to its own ayah only', () => {
    expect(ayahPosition(state(), '2:5')).toEqual({ here: true, playing: true, word: 3, ayahRep: 2 });
    expect(ayahPosition(state(), '2:6')).toEqual({ here: false, playing: false, word: null, ayahRep: 0 });
  });

  it('reaches one ayah either side, within the surah, for words waiting to fade', () => {
    expect(positionNear(state(), ['2:6'])).toBe('2:5');
    expect(positionNear(state(), ['2:4'])).toBe('2:5');
    expect(positionNear(state(), ['2:7', '2:8'])).toBeNull();
    expect(positionNear(state(), ['3:5'])).toBeNull();
    expect(positionNear(state({ verseKey: null }), ['2:5'])).toBeNull();
  });

  it('names the said word only to an ayah that asked', () => {
    expect(saidWord(state(), '2:5', true)).toBe(3);
    expect(saidWord(state(), '2:5', false)).toBeNull();
    expect(saidWord(state(), '2:6', true)).toBeNull();
  });
});
