import type { HintId } from '../catalog';
import { MAX_PER_VISIT, RETIRE_AFTER_SKIPS, isSettled, nextHint } from '../engine';

const ALL_READER: HintId[] = [
  'reader.ayah',
  'reader.listen',
  'reader.mode',
  'reader.surah',
  'reader.page',
  'reader.voice',
];

const base = {
  screen: 'reader' as const,
  eligible: ALL_READER,
  done: [] as HintId[],
  skips: {} as Partial<Record<HintId, number>>,
  stopped: false,
  oldSeen: [] as ('reader' | 'tafsir' | 'practice')[],
  visit: { shown: [] as HintId[], skipped: false },
};

describe('nextHint', () => {
  it('picks the first eligible hint of the screen in catalog order', () => {
    expect(nextHint({ ...base, eligible: ['reader.page', 'reader.listen'] })).toBe('reader.listen');
  });

  it('skips done hints', () => {
    expect(nextHint({ ...base, done: ['reader.ayah', 'reader.listen'] })).toBe('reader.mode');
  });

  it('skips hints skipped twice, but still picks one skipped once', () => {
    expect(RETIRE_AFTER_SKIPS).toBe(2);
    expect(nextHint({ ...base, skips: { 'reader.ayah': 2 } })).toBe('reader.listen');
    expect(nextHint({ ...base, skips: { 'reader.ayah': 1 } })).toBe('reader.ayah');
  });

  it('the old reader flag settles only the ayah hint, because the first word tap set it', () => {
    expect(isSettled('reader.ayah', { done: [], skips: {}, oldSeen: ['reader'] })).toBe(true);
    expect(nextHint({ ...base, oldSeen: ['reader'] })).toBe('reader.listen');
    expect(nextHint({ ...base, oldSeen: ['reader'], done: ['reader.listen'], skips: { 'reader.mode': 1 } })).toBe('reader.mode');
  });

  it('the old tafsir and practice flags still settle their one hint', () => {
    expect(nextHint({ ...base, screen: 'tafsir', eligible: ['tafsir.size'], oldSeen: ['tafsir'] })).toBeNull();
    expect(nextHint({ ...base, screen: 'practice', eligible: ['practice.word'], oldSeen: ['practice'] })).toBeNull();
  });

  it('does not let the old reader flag settle the tafsir hint', () => {
    expect(isSettled('tafsir.size', { done: [], skips: {}, oldSeen: ['reader'] })).toBe(false);
    expect(nextHint({ ...base, screen: 'tafsir', eligible: ['tafsir.size'], oldSeen: ['reader'] })).toBe('tafsir.size');
  });

  it('shows nothing once tips are stopped', () => {
    expect(nextHint({ ...base, stopped: true })).toBeNull();
  });

  it('shows nothing after a skip in this visit', () => {
    expect(nextHint({ ...base, visit: { shown: [], skipped: true } })).toBeNull();
  });

  it('stops at two per visit, and never repeats one shown this visit', () => {
    expect(MAX_PER_VISIT).toBe(2);
    expect(nextHint({ ...base, visit: { shown: ['reader.ayah', 'reader.listen'], skipped: false } })).toBeNull();
    expect(nextHint({ ...base, visit: { shown: ['reader.ayah'], skipped: false } })).toBe('reader.listen');
  });

  it('never returns an id that is not eligible', () => {
    expect(nextHint({ ...base, eligible: [] })).toBeNull();
    expect(nextHint({ ...base, eligible: ['reader.voice'] })).toBe('reader.voice');
  });

  it('never returns a hint of another screen', () => {
    expect(nextHint({ ...base, screen: 'tafsir', eligible: ALL_READER })).toBeNull();
    expect(nextHint({ ...base, screen: 'practice', eligible: ['reader.ayah', 'tafsir.size'] })).toBeNull();
  });
});

describe('isSettled', () => {
  it('is true for done, retired or legacy-seen ids only', () => {
    expect(isSettled('reader.ayah', { done: ['reader.ayah'], skips: {}, oldSeen: [] })).toBe(true);
    expect(isSettled('reader.ayah', { done: [], skips: { 'reader.ayah': 2 }, oldSeen: [] })).toBe(true);
    expect(isSettled('reader.ayah', { done: [], skips: {}, oldSeen: ['reader'] })).toBe(true);
    expect(isSettled('reader.ayah', { done: [], skips: { 'reader.ayah': 1 }, oldSeen: [] })).toBe(false);
  });
});
