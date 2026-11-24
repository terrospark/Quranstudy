import { act, renderHook } from '@testing-library/react-native';
import { useVersesByPage } from '../../../../api/queries';
import { usePlayer } from '../../../../audio/player';
import { FOLLOW_PAUSE_MS } from '../../useAutoScroll';
import { pageForLocation, mushafEdition } from '../../mushafEditions';
import { lineFraction, useRecitedAyah, type RecitedFollowList } from '../useRecitedAyah';

jest.mock('../../../../api/queries', () => ({ useVersesByPage: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const PAGE_HEIGHT = 900;
const page = pageForLocation(mushafEdition('uthmani'), 77, 20);

function list(): RecitedFollowList & { scrollToOffset: jest.Mock; scrollToIndex: jest.Mock } {
  return {
    getLayout: (index: number) => ({ y: index * PAGE_HEIGHT, height: PAGE_HEIGHT }),
    getFirstItemOffset: () => 0,
    scrollToOffset: jest.fn(),
    scrollToIndex: jest.fn(),
  };
}

beforeEach(() => {
  (useVersesByPage as jest.Mock).mockReturnValue({ data: [] });
  usePlayer.setState({ playing: false, verseKey: null, phase: 'recitation' });
});

describe('useRecitedAyah', () => {
  it('names the Recited ayah only while recitation plays', async () => {
    const listRef = { current: list() };
    const { result } = await renderHook(() =>
      useRecitedAyah({ script: 'uthmani', listRef, offsetRef: { current: 0 }, viewTop: 100, viewBottom: 700, reduceMotion: true }),
    );
    expect(result.current.recitedVerseKey).toBeNull();
    await act(async () => usePlayer.setState({ playing: true, verseKey: '77:20' }));
    expect(result.current.recitedVerseKey).toBe('77:20');
    await act(async () => usePlayer.setState({ phase: 'bismillah' }));
    expect(result.current.recitedVerseKey).toBeNull();
  });

  it('scrolls the page to the Recited ayah when it is out of view', async () => {
    const listRef = { current: list() };
    await renderHook(() =>
      useRecitedAyah({ script: 'uthmani', listRef, offsetRef: { current: 0 }, viewTop: 100, viewBottom: 700, reduceMotion: true }),
    );
    await act(async () => usePlayer.setState({ playing: true, verseKey: '77:20' }));
    expect(listRef.current.scrollToOffset).toHaveBeenCalledWith({ offset: (page - 1) * PAGE_HEIGHT - 124, animated: false });
  });

  it('leaves the page still for a while after the Learner scrolls', async () => {
    const listRef = { current: list() };
    const { result } = await renderHook(() =>
      useRecitedAyah({ script: 'uthmani', listRef, offsetRef: { current: 0 }, viewTop: 100, viewBottom: 700, reduceMotion: true }),
    );
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    result.current.noteUserDrag();
    await act(async () => usePlayer.setState({ playing: true, verseKey: '77:20' }));
    expect(listRef.current.scrollToOffset).not.toHaveBeenCalled();
    now.mockReturnValue(1_000_000 + FOLLOW_PAUSE_MS + 1);
    await act(async () => usePlayer.setState({ verseKey: '77:21' }));
    expect(listRef.current.scrollToOffset).toHaveBeenCalled();
    now.mockRestore();
  });

  it('does not move a page that already shows the Recited ayah', async () => {
    const listRef = { current: list() };
    const offsetRef = { current: (page - 1) * PAGE_HEIGHT - 150 };
    await renderHook(() => useRecitedAyah({ script: 'uthmani', listRef, offsetRef, viewTop: 100, viewBottom: 700, reduceMotion: true }));
    await act(async () => usePlayer.setState({ playing: true, verseKey: '77:20' }));
    expect(listRef.current.scrollToOffset).not.toHaveBeenCalled();
  });
});

describe('the Return pill state', () => {
  it('says which way the Recited ayah lies once the Learner scrolls away, and returns to it', async () => {
    const listRef = { current: list() };
    const offsetRef = { current: 0 };
    const { result } = await renderHook(() =>
      useRecitedAyah({ script: 'uthmani', listRef, offsetRef, viewTop: 100, viewBottom: 700, reduceMotion: true }),
    );
    await act(async () => usePlayer.setState({ playing: true, verseKey: '77:20' }));
    expect(result.current.away).toBeNull();
    // The Learner drags far below it.
    result.current.noteUserDrag();
    offsetRef.current = (page + 3) * PAGE_HEIGHT;
    await act(async () => result.current.checkInView());
    expect(result.current.away).toBe('up');
    listRef.current.scrollToOffset.mockClear();
    await act(async () => result.current.returnToRecited());
    expect(result.current.away).toBeNull();
    expect(listRef.current.scrollToOffset).toHaveBeenCalledWith({ offset: (page - 1) * PAGE_HEIGHT - 124, animated: false });
  });

  it('points down when the Recited ayah is further on', async () => {
    const listRef = { current: list() };
    const offsetRef = { current: (page - 1) * PAGE_HEIGHT - 150 };
    const { result } = await renderHook(() =>
      useRecitedAyah({ script: 'uthmani', listRef, offsetRef, viewTop: 100, viewBottom: 700, reduceMotion: true }),
    );
    await act(async () => usePlayer.setState({ playing: true, verseKey: '77:20' }));
    offsetRef.current = (page - 4) * PAGE_HEIGHT;
    await act(async () => result.current.checkInView());
    expect(result.current.away).toBe('down');
  });

  it('is away from nothing once recitation stops', async () => {
    const listRef = { current: list() };
    const offsetRef = { current: 0 };
    const { result } = await renderHook(() =>
      useRecitedAyah({ script: 'uthmani', listRef, offsetRef, viewTop: 100, viewBottom: 700, reduceMotion: true }),
    );
    await act(async () => usePlayer.setState({ playing: true, verseKey: '77:20' }));
    offsetRef.current = (page + 3) * PAGE_HEIGHT;
    await act(async () => result.current.checkInView());
    await act(async () => usePlayer.setState({ playing: false }));
    expect(result.current.away).toBeNull();
  });
});

describe('lineFraction', () => {
  it('is how far down the page a line starts', () => {
    expect(lineFraction(0, 15)).toBe(0);
    expect(lineFraction(5, 10)).toBe(0.5);
    expect(lineFraction(3, 0)).toBe(0);
  });
});
