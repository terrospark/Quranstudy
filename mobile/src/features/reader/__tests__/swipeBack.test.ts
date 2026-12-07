import { describe, expect, it } from '@jest/globals';
import { readerSurface } from '../readerSettings';
import { readerSwipeBack } from '../swipeBack';

describe('swiping back out of the reader', () => {
  it('works in Study and in the scrolling Mushaf', () => {
    expect(readerSwipeBack('study')).toBe(true);
    expect(readerSwipeBack('scroll')).toBe(true);
  });

  it('is off in the paged Mushaf, where the same swipe turns the page', () => {
    expect(readerSwipeBack('pages')).toBe(false);
  });

  it('follows the saved layout and motion', () => {
    expect(readerSwipeBack(readerSurface({ layout: 'mushaf', mushafMotion: 'pages' }))).toBe(false);
    expect(readerSwipeBack(readerSurface({ layout: 'mushaf', mushafMotion: 'scroll' }))).toBe(true);
    expect(readerSwipeBack(readerSurface({ layout: 'wordByWord', mushafMotion: 'pages' }))).toBe(true);
  });
});
