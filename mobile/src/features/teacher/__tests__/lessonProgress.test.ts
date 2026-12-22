import { freshCheckpoint, missedOf, resumeStep, type LessonCheckpoint } from '../lessonProgress';

const saved = (over: Partial<LessonCheckpoint>): LessonCheckpoint => ({
  signature: 's',
  beat: 'drill',
  drillIdx: 0,
  results: [],
  malamIdx: 0,
  savedAt: 1_000,
  ...over,
});
const r = (location: string) => ({ location, correct: true });

describe('resumeStep', () => {
  it('resumes an unanswered check where it was', () => {
    expect(resumeStep(saved({ drillIdx: 1, results: [r('1:2:1')] }), 3, true)).toEqual({ beat: 'drill', drillIdx: 1 });
  });

  it('never asks a check again once it was answered, so no word is graded twice', () => {
    expect(resumeStep(saved({ drillIdx: 0, results: [r('1:2:1')] }), 3, true)).toEqual({ beat: 'drill', drillIdx: 1 });
  });

  it('goes on to the Malam when the last check was answered, or the check has fewer questions now', () => {
    expect(resumeStep(saved({ drillIdx: 2, results: [r('a'), r('b'), r('c')] }), 3, true).beat).toBe('unlock');
    expect(resumeStep(saved({ drillIdx: 4 }), 3, true).beat).toBe('unlock');
  });

  it('a read-back that no longer exists resumes at the Malam', () => {
    expect(resumeStep(saved({ beat: 'readBack' }), 0, false).beat).toBe('unlock');
    expect(resumeStep(saved({ beat: 'readBack' }), 0, true).beat).toBe('readBack');
  });

  it('a lesson left on the old Look step resumes at the Malam, since that step is gone', () => {
    expect(resumeStep(saved({ beat: 'look' }), 3, true).beat).toBe('unlock');
  });
});

describe('missed words', () => {
  const miss = (location: string) => ({ location, correct: false });

  it('are the ones answered wrong the first time, in the order they were asked', () => {
    expect(missedOf([miss('a'), r('b'), miss('c')])).toEqual(['a', 'c']);
  });

  it('are still asked again when the lesson was left after the last check', () => {
    expect(resumeStep(saved({ drillIdx: 1, results: [miss('a'), r('b')] }), 2, true)).toEqual({ beat: 'drill', drillIdx: 1, pending: ['a'] });
  });

  it('pick up at the ones not known yet, and go on once none is left', () => {
    const results = [miss('a'), miss('b')];
    expect(resumeStep(saved({ drillIdx: 1, results, pending: ['b'] }), 2, true).pending).toEqual(['b']);
    expect(resumeStep(saved({ drillIdx: 1, results, pending: [] }), 2, true).beat).toBe('unlock');
  });
});

describe('freshCheckpoint', () => {
  it('drops a checkpoint for a different lesson, or older than seven days', () => {
    expect(freshCheckpoint(saved({}), 's', 2_000)).toBeTruthy();
    expect(freshCheckpoint(saved({}), 'other', 2_000)).toBeUndefined();
    expect(freshCheckpoint(saved({}), 's', 1_000 + 8 * 24 * 3600 * 1000)).toBeUndefined();
  });
});
