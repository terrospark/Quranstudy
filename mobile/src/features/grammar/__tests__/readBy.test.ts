import { CHAPTERS } from '../chapters';

// The real table has no person in it until recordings are imported, so the test gives it some.
jest.mock('../voiceClips', () => ({
  CLIPS: { بَ: 1, تَ: 2, 'هَذَا كِتَابٌ.': 3 },
  REAL: new Set(['بَ']),
  READ_BY: { 'g-01': 'people', 'b1-02': 'mixed' },
}));
import { clipFor, readBy } from '../voice';

it('plays a letter on its own only when a person read it', () => {
  expect(clipFor('بَ')).toBe(1);
  expect(clipFor('تَ')).toBeNull();
  expect(clipFor('هَذَا كِتَابٌ.')).toBe(3);
});

it('says who reads a lesson, and calls it the AI voice unless a person is listed', () => {
  expect(readBy('g-01')).toBe('people');
  expect(readBy('b1-02')).toBe('mixed');
  expect(readBy(CHAPTERS.at(-1)!.id)).toBe('ai');
});
