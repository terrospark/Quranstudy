import { bareLetters, masteryOf, termFor } from '../harakat';

it('strips the harakat but keeps the letters', () => {
  expect(bareLetters('الاِسْمُ')).toBe('الاسم');
  expect(bareLetters('اسم')).toBe('اسم');
});

it('reads mastery from the counts', () => {
  expect(masteryOf({ started: false, complete: false, mastered: 0 })).toBe('new');
  expect(masteryOf({ started: true, complete: false, mastered: 0 })).toBe('learning');
  expect(masteryOf({ started: true, complete: false, mastered: 3 })).toBe('learning');
  expect(masteryOf({ started: true, complete: true, mastered: 8 })).toBe('mastered');
});

it('shows the vowels once a topic is under way', () => {
  expect(termFor('الاِسْمُ', 'new')).toBe('الاسم');
  expect(termFor('الاِسْمُ', 'learning')).toBe('الاِسْمُ');
  expect(termFor('الاِسْمُ', 'mastered')).toBe('الاِسْمُ');
});
