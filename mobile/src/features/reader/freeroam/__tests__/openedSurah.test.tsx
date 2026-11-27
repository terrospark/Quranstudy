import { act, renderHook } from '@testing-library/react-native';
import { useVersesByPage } from '../../../../api/queries';
import { groupMushafPages } from '../../mushafPages';
import { useOpenedSurah } from '../useOpenedSurah';
import type { RecitedFollowList } from '../useRecitedAyah';

jest.mock('../../../../api/queries', () => ({ useVersesByPage: jest.fn() }));
jest.mock('../../mushafPages', () => ({ groupMushafPages: jest.fn() }));

const PAGE_HEIGHT = 1000;
// Page 604: Al-Ikhlas, Al-Falaq and An-Nas share it. Ten lines; An-Nas begins on the seventh.
const lines = [
  ...Array.from({ length: 3 }, (_, i) => ({ verseKeys: [`112:${i + 1}`] })),
  ...Array.from({ length: 3 }, (_, i) => ({ verseKeys: [`113:${i + 1}`] })),
  ...Array.from({ length: 4 }, (_, i) => ({ verseKeys: [`114:${i + 1}`] })),
];

function list(measured = true): RecitedFollowList & { scrollToOffset: jest.Mock } {
  return {
    getLayout: (index: number) => (measured ? { y: index * PAGE_HEIGHT, height: PAGE_HEIGHT } : undefined),
    getFirstItemOffset: () => 0,
    scrollToOffset: jest.fn(),
    scrollToIndex: jest.fn(),
  };
}

const open = (over: Partial<Parameters<typeof useOpenedSurah>[0]> = {}, listRef = { current: list() }) =>
  renderHook(
    (props: { currentPage: number }) =>
      useOpenedSurah({ chapter: 114, page: 604, enabled: true, script: 'uthmani', listRef, viewTop: 100, ...props, ...over }),
    { initialProps: { currentPage: 604 } },
  );

beforeEach(() => {
  jest.useFakeTimers();
  (useVersesByPage as jest.Mock).mockReturnValue({ data: [{}] });
  (groupMushafPages as jest.Mock).mockReturnValue([{ pageNumber: 604, lines }]);
});
afterEach(() => jest.useRealTimers());

describe('useOpenedSurah', () => {
  it('names the surah that was opened, not the one at the top of its page', async () => {
    const { result } = await open();
    expect(result.current.chapter).toBe(114);
  });

  it('scrolls down the page to where the surah begins', async () => {
    const listRef = { current: list() };
    await open({}, listRef);
    expect(listRef.current.scrollToOffset).toHaveBeenCalledTimes(1);
    expect(listRef.current.scrollToOffset).toHaveBeenCalledWith({ offset: 603 * PAGE_HEIGHT + 600 - 100, animated: false });
  });

  it('waits for the page to be measured before scrolling', async () => {
    const listRef = { current: list(false) };
    await open({}, listRef);
    expect(listRef.current.scrollToOffset).not.toHaveBeenCalled();
    listRef.current.getLayout = (index: number) => ({ y: index * PAGE_HEIGHT, height: PAGE_HEIGHT });
    await act(async () => void jest.advanceTimersByTime(60));
    expect(listRef.current.scrollToOffset).toHaveBeenCalledTimes(1);
  });

  it('leaves the page alone when the surah starts at the top of it', async () => {
    (groupMushafPages as jest.Mock).mockReturnValue([{ pageNumber: 604, lines: lines.slice(6) }]);
    const listRef = { current: list() };
    const { result } = await open({}, listRef);
    expect(listRef.current.scrollToOffset).not.toHaveBeenCalled();
    expect(result.current.chapter).toBe(114);
  });

  it('lets go once the Learner scrolls, or the page moves on', async () => {
    const dragged = await open();
    await act(async () => dragged.result.current.release());
    expect(dragged.result.current.chapter).toBeNull();

    const moved = await open();
    await moved.rerender({ currentPage: 603 });
    expect(moved.result.current.chapter).toBeNull();
  });

  it('does nothing when the reader was opened at an ayah or a page', async () => {
    const listRef = { current: list() };
    const { result } = await open({ enabled: false }, listRef);
    expect(result.current.chapter).toBeNull();
    expect(listRef.current.scrollToOffset).not.toHaveBeenCalled();
  });
});
