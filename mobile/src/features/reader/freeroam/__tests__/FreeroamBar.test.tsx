import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactElement } from 'react';
import { useVerses, useChapters } from '../../../../api/queries';
import { shareAyahCard } from '../../AyahShareCard';
import { showReaderMenu } from '../../readerMenu';
import { useBookmark } from '../../readerChrome';
import { usePlayAction } from '../../usePlayAction';
import { FreeroamBar, juzFractionLabel } from '../FreeroamBar';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() } }));
jest.mock('../../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../../api/queries', () => ({ useVerses: jest.fn(), useChapters: jest.fn() }));
jest.mock('../../usePlayAction', () => ({ usePlayAction: jest.fn() }));
jest.mock('../../readerChrome', () => ({ useBookmark: jest.fn() }));
jest.mock('../../AyahShareCard', () => ({ shareAyahCard: jest.fn() }));
jest.mock('../../readerMenu', () => ({ readerMenuItems: jest.fn(() => [{ label: 'Playback' }]), showReaderMenu: jest.fn() }));

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

const play = jest.fn();
const bookmark = jest.fn();
const faster = jest.fn();
const slower = jest.fn();
const start = jest.fn();
const stop = jest.fn();

const verses = [
  { verseKey: '33:40', verseNumber: 40, textUthmani: 'ٱلْحَمْدُ', pageNumber: 420, juzNumber: 21, words: [], translations: [{ resourceId: 20, resourceName: 'Sahih', text: 'Praise <sup>1</sup>be to Allah' }] },
  { verseKey: '33:41', verseNumber: 41, textUthmani: 'يَٰٓأَيُّهَا', pageNumber: 420, juzNumber: 21, words: [], translations: [{ resourceId: 20, resourceName: 'Sahih', text: 'O you who believe' }] },
];

function bar(over: Partial<React.ComponentProps<typeof FreeroamBar>> = {}) {
  return wrap(
    <FreeroamBar
      chapter={33}
      visibleVerse={() => 40}
      page={420}
      tappedVerseKey={null}
      juzRemaining={0.75}
      autoScroll={{ running: false, start, stop, minutesPerJuz: 30, faster, slower, remainingMs: 260000 }}
      {...over}
    />,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  (usePlayAction as jest.Mock).mockReturnValue({ play, playing: false, loading: false });
  (useBookmark as jest.Mock).mockReturnValue(bookmark);
  (useVerses as jest.Mock).mockReturnValue({ data: verses });
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 33, nameSimple: 'Al-Ahzab', nameArabic: 'الأحزاب' }] });
});

describe('FreeroamBar', () => {
  it('has the six buttons Majeed has, in order', async () => {
    await render(bar());
    for (const name of ['Play', 'Bookmarks', 'Auto Scroll', 'Share', 'Translation', 'More']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('plays from the ayah in view', async () => {
    await render(bar());
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('saves a bookmark', async () => {
    await render(bar());
    await fireEvent.press(screen.getByRole('button', { name: 'Bookmarks' }));
    expect(bookmark).toHaveBeenCalledTimes(1);
  });

  it('starts auto scroll and shows the countdown pill with the pace controls once it runs', async () => {
    const { rerender } = await render(bar());
    expect(screen.queryByTestId('freeroam-autoscroll-pill')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Auto Scroll' }));
    expect(start).toHaveBeenCalledTimes(1);
    await rerender(bar({ autoScroll: { running: true, start, stop, minutesPerJuz: 30, faster, slower, remainingMs: 260000 } }));
    expect(screen.getByText('¾ Juz: 4m 20s remaining')).toBeTruthy();
    expect(screen.getByText('30 min/juz')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Faster' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Slower' }));
    expect(faster).toHaveBeenCalledTimes(1);
    expect(slower).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Auto Scroll' }));
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('shares the ayah in view as a card', async () => {
    await render(bar());
    await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
    expect(shareAyahCard).toHaveBeenCalledWith(
      expect.objectContaining({ verseKey: '33:40', verseNumber: 40, englishText: 'Praise be to Allah', surahNameSimple: 'Al-Ahzab', pageNumber: 420, juzNumber: 21 }),
    );
  });

  it('opens the translation of the ayah last tapped', async () => {
    await render(bar({ tappedVerseKey: '33:41' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Translation' }));
    expect(screen.getByText('O you who believe')).toBeTruthy();
  });

  it('falls back to the ayah in view when none was tapped', async () => {
    await render(bar());
    await fireEvent.press(screen.getByRole('button', { name: 'Translation' }));
    expect(screen.getByText('Praise be to Allah')).toBeTruthy();
  });

  it('shows the reader menu from More', async () => {
    await render(bar());
    await fireEvent.press(screen.getByRole('button', { name: 'More' }));
    expect(showReaderMenu).toHaveBeenCalledTimes(1);
  });
});

describe('juzFractionLabel', () => {
  it('rounds the juz left to quarters', () => {
    expect(juzFractionLabel(1)).toBe('1');
    expect(juzFractionLabel(0.74)).toBe('¾');
    expect(juzFractionLabel(0.5)).toBe('½');
    expect(juzFractionLabel(0.2)).toBe('¼');
    expect(juzFractionLabel(0.05)).toBe('¼');
  });
});
