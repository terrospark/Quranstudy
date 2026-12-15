import { act, renderHook } from '@testing-library/react-native';
import { useVersesByPage } from '../../../../api/queries';
import { usePlayer } from '../../../../audio/player';
import { pageForLocation, mushafEdition } from '../../mushafEditions';
import { groupMushafPages } from '../../mushafPages';
import { useRecitedAyah, type RecitedFollowList } from '../useRecitedAyah';

jest.mock('../../../../api/queries', () => ({ useVersesByPage: jest.fn() }));
jest.mock('../../mushafPages', () => ({ groupMushafPages: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const PAGE_HEIGHT = 1000;
const page = pageForLocation(mushafEdition('uthmani'), 77, 20);
const pageTop = (page - 1) * PAGE_HEIGHT;

// Ten lines of 100: the Recited ayah (77:20) runs over lines 2 to 5, so from 200 to 600 down its page.
const keys = ['77:19', '77:19', '77:20', '77:20', '77:20', '77:20', '77:21', '77:21', '77:22', '77:22'];

function list(): RecitedFollowList {
  return {
    getLayout: (index: number) => ({ y: index * PAGE_HEIGHT, height: PAGE_HEIGHT }),
    getFirstItemOffset: () => 0,
    scrollToOffset: jest.fn(),
    scrollToIndex: jest.fn(),
  };
}

async function awayAt(offset: number) {
  const listRef = { current: list() };
  const offsetRef = { current: pageTop };
  const { result } = await renderHook(() =>
    useRecitedAyah({ script: 'uthmani', listRef, offsetRef, viewTop: 100, viewBottom: 700, reduceMotion: true }),
  );
  await act(async () => usePlayer.setState({ playing: true, verseKey: '77:20' }));
  result.current.noteUserDrag();
  offsetRef.current = offset;
  await act(async () => result.current.checkInView());
  return result.current.away;
}

beforeEach(() => {
  (useVersesByPage as jest.Mock).mockReturnValue({ data: [] });
  (groupMushafPages as jest.Mock).mockReturnValue([{ pageNumber: page, lines: keys.map((key) => ({ verseKeys: [key] })) }]);
  usePlayer.setState({ playing: false, verseKey: null, phase: 'recitation' });
});

describe('a Recited ayah of several lines', () => {
  it('is not away while its later lines still show, though its first line has scrolled off', async () => {
    // The view starts 300 down the page: the ayah's first line (200) is above it, its last (to 600) is not.
    expect(await awayAt(pageTop + 200)).toBeNull();
  });

  it('is away, upwards, once its last line has gone too', async () => {
    expect(await awayAt(pageTop + 600)).toBe('up');
  });

  it('is away, downwards, while it is all below the view', async () => {
    expect(await awayAt(pageTop - 600)).toBe('down');
  });
});
