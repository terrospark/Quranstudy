import { describe, expect, it } from '@jest/globals';
import { readerSwipeBack } from '../swipeBack';

describe('swiping back out of the reader', () => {
  it('works in word by word and Free roam', () => {
    expect(readerSwipeBack('wordByWord')).toBe(true);
    expect(readerSwipeBack('freeroam')).toBe(true);
  });

  it('is off in the Mushaf, where the same swipe turns the page', () => {
    expect(readerSwipeBack('mushaf')).toBe(false);
  });
});
