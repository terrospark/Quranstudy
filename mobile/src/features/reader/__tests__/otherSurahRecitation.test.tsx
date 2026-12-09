/**
 * "The Mushaf keeps opening random surahs": a recitation of another surah, playing or paused, must
 * not rename, scroll away from, or take the saved place of the surah the reader opened.
 */
import { AppState, Text } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { useChapters, useVersesByPage } from '../../../api/queries';
import type { Chapter } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { markReaderMounted, useReaderPosition } from '../../../state/readerPosition';
import { pageForLocation, mushafEdition } from '../mushafEditions';
import { useChipName } from '../readerChrome';
import { goFromSheet } from '../surahChooser';
import { useRecitedAyah, type RecitedFollowList } from '../freeroam/useRecitedAyah';

jest.mock('../../../api/queries', () => ({
  useChapters: jest.fn(),
  useJuzs: jest.fn(() => ({ data: [] })),
  useVersesByPage: jest.fn(),
}));
jest.mock('../usePlayAction', () => ({ usePlayAction: () => ({ disabled: true, mine: false, play: jest.fn() }) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const chapter = (id: number, nameSimple: string): Chapter =>
  ({ id, nameSimple, nameArabic: '', translatedName: '', versesCount: 286, revelationPlace: 'makkah', firstPage: 1, bismillahPre: true }) as unknown as Chapter;
const BAQARAH = chapter(2, 'Al-Baqarah');
const KAHF = chapter(18, 'Al-Kahf');

beforeEach(() => {
  (useChapters as jest.Mock).mockReturnValue({ data: [BAQARAH, KAHF], error: null });
  (useVersesByPage as jest.Mock).mockReturnValue({ data: [] });
  usePlayer.setState({ chapter: null, verseKey: null, playing: false, phase: 'recitation' });
});

describe('H3 map sheet: goFromSheet = router.back(); router.replace(path)', () => {
  it('lands on the chosen surah with fresh params, and Back still leaves the reader', async () => {
    await renderRouter({
      _layout: () => <Stack />,
      index: () => <Text>home</Text>,
      'reader/[chapter]': function Reader() {
        const { chapter: c, verse } = useLocalSearchParams<{ chapter: string; verse?: string }>();
        return <Text>{`reader ${c} verse ${verse ?? '-'}`}</Text>;
      },
      'reader/map': () => <Text>map</Text>,
    });
    await act(async () => router.push('/reader/2?verse=255'));
    await act(async () => router.push('/reader/map'));
    expect(screen.getByText('map')).toBeTruthy();
    await act(async () => goFromSheet('/reader/18'));
    expect(screen).toHavePathname('/reader/18');
    expect(screen.getByText('reader 18 verse -')).toBeTruthy();
    expect(screen.queryByText('reader 2 verse 255')).toBeNull();
    await act(async () => router.back());
    expect(screen).toHavePathname('/');
  });
});

describe('H5 header chip while another surah is loaded in the player', () => {
  it('a paused recitation of Al-Baqarah does not rename the opened Al-Kahf in the chip', async () => {
    // Listened to 2:255, paused (not stopped), then opened surah 18 from the Read tab.
    usePlayer.setState({ chapter: 2, verseKey: '2:255', playing: false });
    const { result } = await renderHook(() => useChipName(18, KAHF));
    // Expected: the reader names the surah it opened.
    expect(result.current).toBe('Al-Kahf');
  });
});

describe('H5/H2 Mushaf Scroll motion opened while another surah is reciting', () => {
  const PAGE_HEIGHT = 900;
  const list = (): RecitedFollowList & { scrollToOffset: jest.Mock; scrollToIndex: jest.Mock } => ({
    getLayout: (index: number) => ({ y: index * PAGE_HEIGHT, height: PAGE_HEIGHT }),
    getFirstItemOffset: () => 0,
    scrollToOffset: jest.fn(),
    scrollToIndex: jest.fn(),
  });

  it('opening Al-Kahf while Al-Baqarah recites keeps Al-Kahf on screen', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:255', playing: true });
    const kahfPage = pageForLocation(mushafEdition('uthmani'), 18, 1);
    const listRef = { current: list() };
    // The list has just opened at Al-Kahf's first page.
    const offsetRef = { current: (kahfPage - 1) * PAGE_HEIGHT };
    await renderHook(() =>
      useRecitedAyah({ script: 'uthmani', listRef, offsetRef, viewTop: 100, viewBottom: 700, reduceMotion: true, openedChapter: 18 }),
    );
    // Expected: the surah the Learner picked stays on screen.
    expect(listRef.current.scrollToOffset).not.toHaveBeenCalled();
    expect(listRef.current.scrollToIndex).not.toHaveBeenCalled();
  });
});

describe('Saved place (lastReaderPath) while reading one surah and listening to another', () => {
  it('the playing surah does not overwrite the saved place of the surah open in front', async () => {
    (AppState as unknown as { currentState: string }).currentState = 'active';
    useReaderPosition.setState({ lastReaderPath: '/reader/18' });
    const unmount = markReaderMounted(18);
    await act(async () => usePlayer.setState({ chapter: 2, verseKey: '2:255', playing: true }));
    // Expected: Al-Kahf (open, in front) keeps the place.
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/18');
    unmount();
  });
});
