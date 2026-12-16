import { router } from 'expo-router';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { makeMutable } from 'react-native-reanimated';
import { useChapters, useVerses } from '../../../../api/queries';
import { shareAyahCard } from '../../AyahShareCard';
import { getMushafStyle } from '../../mushafStyles';
import { chromePalette } from '../chromePalette';
import { SPOTLIGHT_BAND, TranslationCard, bandOf } from '../TranslationCard';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() } }));
jest.mock('../../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../../api/queries', () => ({ useVerses: jest.fn(), useChapters: jest.fn() }));
jest.mock('../../AyahShareCard', () => ({ shareAyahCard: jest.fn() }));

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

const verses = [
  { verseKey: '50:2', verseNumber: 2, textUthmani: 'بَلْ', pageNumber: 518, juzNumber: 26, words: [], translations: [{ resourceId: 20, resourceName: 'Saheeh International', text: 'But they wonder<sup foot_note=1>1</sup>' }] },
];
const style = getMushafStyle('green');
const onClose = jest.fn();

function card(over: Partial<React.ComponentProps<typeof TranslationCard>> = {}) {
  return wrap(
    <TranslationCard
      verseKey="50:2"
      anchor={{ y: 300, scroll: 0 }}
      scrollY={makeMutable(0)}
      headerBottom={120}
      barTop={760}
      palette={chromePalette({ buttonFill: '#0B7A5B', buttonInk: '#FFFFFF' })}
      style={style}
      hidden={false}
      onClose={onClose}
      {...over}
    />,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false });
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 50, nameSimple: 'Qaf', nameArabic: 'ق' }] });
});

describe('TranslationCard', () => {
  it('shows the ayah number, its Translation with footnote marks stripped, and no translator credit', async () => {
    await render(card());
    // The medallion is decoration; the card's label already reads the ayah to VoiceOver.
    expect(screen.getByText('٢', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('50:2')).toBeTruthy();
    expect(screen.getByText('But they wonder')).toBeTruthy();
    expect(screen.queryByText('Saheeh International')).toBeNull();
    expect(screen.getByLabelText('Translation of ayah 50:2')).toBeTruthy();
  });

  it('dims the page around a tapped ayah, and not when docked for the Ayah in view', async () => {
    const { rerender } = await render(card());
    expect(screen.getByTestId('translation-spotlight')).toBeTruthy();
    await rerender(card({ anchor: null }));
    expect(screen.queryByTestId('translation-spotlight')).toBeNull();
  });

  it('clears every line of a long ayah, not just the band around the tap', async () => {
    await render(card({ anchor: { y: 300, scroll: 0, band: { top: 180, bottom: 460 } } }));
    expect(bandOf({ y: 300, scroll: 0, band: { top: 180, bottom: 460 } })).toEqual({ top: 180, bottom: 460 });
    expect(bandOf({ y: 300, scroll: 0 })).toEqual({ top: 300 - SPOTLIGHT_BAND / 2, bottom: 300 + SPOTLIGHT_BAND / 2 });
    expect(StyleSheet.flatten(screen.getByTestId('translation-veil-above').props.style).height).toBe(180);
    expect(StyleSheet.flatten(screen.getByTestId('translation-veil-below').props.style).top).toBe(460);
  });

  it('closes from its close button', async () => {
    await render(card());
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shares this ayah as a card', async () => {
    await render(card());
    await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
    expect(shareAyahCard).toHaveBeenCalledWith(expect.objectContaining({ verseKey: '50:2', englishText: 'But they wonder', surahNameSimple: 'Qaf' }));
  });

  it('opens the Tafsir of this ayah', async () => {
    await render(card());
    await fireEvent.press(screen.getByRole('button', { name: 'Tafsir' }));
    expect(router.push).toHaveBeenCalledWith('/reader/tafsir?key=50:2');
  });

  it('shimmers while the Translation loads, then says so when it is unavailable offline', async () => {
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, isLoading: true });
    const { rerender } = await render(card());
    expect(screen.getByTestId('translation-card-loading')).toBeTruthy();
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, isLoading: false });
    await rerender(card());
    expect(screen.getByText('Translation unavailable offline')).toBeTruthy();
  });

  it('keeps every button at least 44pt tall', async () => {
    await render(card());
    for (const name of ['Close', 'Share', 'Tafsir']) {
      const flat = [screen.getByRole('button', { name }).props.style].flat(3).reduce((a, b) => ({ ...a, ...b }), {});
      expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    }
  });
});
