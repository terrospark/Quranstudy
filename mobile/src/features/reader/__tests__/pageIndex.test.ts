import {
  JUZ_START_PAGES,
  leadingChapterForPage,
  pageForRtlIndex,
  pageForRtlOffset,
  pageForRtlSwipe,
  pagerWindow,
  proportionalWordBoxes,
  rtlOffsetForPage,
  shouldAutoTurn,
} from '../pageIndex';
import { mergeReaderPosition, useReaderPosition } from '../../../state/readerPosition';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('Madinah page index and scan geometry', () => {
  it('contains the verified juz starts and known surah anchors', () => {
    expect(JUZ_START_PAGES).toHaveLength(30);
    expect(JUZ_START_PAGES[0]).toBe(1);
    expect(JUZ_START_PAGES[29]).toBe(582);
    expect(leadingChapterForPage(1)).toBe(1);
    expect(leadingChapterForPage(2)).toBe(2);
    expect(leadingChapterForPage(604)).toBe(114);
  });

  it('windows only current ±2 and clamps at the book edges', () => {
    expect(pagerWindow(1)).toEqual([1, 2, 3]);
    expect(pagerWindow(100)).toEqual([98, 99, 100, 101, 102]);
    expect(pagerWindow(604)).toEqual([602, 603, 604]);
  });

  it('advances right-to-left and maps inverted indices explicitly', () => {
    expect(pageForRtlSwipe(10, -80)).toBe(11);
    expect(pageForRtlSwipe(10, 80)).toBe(9);
    expect(pageForRtlSwipe(604, -80)).toBe(604);
    expect(pageForRtlIndex(0)).toBe(1);
    expect(pageForRtlIndex(603)).toBe(604);
  });

  it.each([1, 2, 300, 604])('round-trips page %i through inverted-list offset math', (page) => {
    const width = 390;
    const offset = rtlOffsetForPage(page, width);
    expect(offset).toBe((page - 1) * width);
    expect(pageForRtlOffset(offset, width)).toBe(page);
  });

  it('tiles a line band proportionally, right-to-left, without exceeding bounds', () => {
    const boxes = proportionalWordBoxes(
      [
        { location: '1:1:1', verseKey: '1:1', text: 'abc', lineNumber: 1 },
        { location: '1:1:2', verseKey: '1:1', text: 'de', lineNumber: 1 },
        { location: '1:1:3', verseKey: '1:1', text: 'f', lineNumber: 1 },
      ],
      [{ left: 0.1, right: 0.9, top: 0.2, bottom: 0.3 }],
    );
    expect(boxes).toHaveLength(3);
    expect(boxes[0]!.left + boxes[0]!.width).toBeCloseTo(0.9);
    expect(boxes[2]!.left).toBeCloseTo(0.1);
    expect(boxes.reduce((sum, box) => sum + box.width, 0)).toBeCloseTo(0.8);
    expect(boxes.every((box) => box.left >= 0.1 && box.left + box.width <= 0.9)).toBe(true);
  });

  it('auto-turns only during playback when the target page differs', () => {
    expect(shouldAutoTurn(8, 9, true)).toBe(true);
    expect(shouldAutoTurn(8, 8, true)).toBe(false);
    expect(shouldAutoTurn(8, 9, false)).toBe(false);
    expect(shouldAutoTurn(8, null, true)).toBe(false);
  });

  it('persists a valid last page and safely migrates legacy reader paths', () => {
    useReaderPosition.getState().setLastPage(287);
    const saved = useReaderPosition.persist.getOptions().partialize?.(useReaderPosition.getState());
    expect(saved).toMatchObject({ lastPageNumber: 287 });
    expect(mergeReaderPosition({ lastReaderPath: '/reader/2?verse=3', lastPageNumber: 287 }, useReaderPosition.getState()))
      .toMatchObject({ lastReaderPath: '/reader/2?verse=3', lastPageNumber: 287 });
    expect(mergeReaderPosition({ lastReaderPath: '/reader/2' }, useReaderPosition.getState()).lastPageNumber).toBeNull();
    useReaderPosition.getState().setLastPage(605);
    expect(useReaderPosition.getState().lastPageNumber).toBeNull();
  });
});
