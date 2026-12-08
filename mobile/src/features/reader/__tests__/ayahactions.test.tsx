import { StyleSheet } from 'react-native';
import { fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { inMvp } from '../../mvp';
import { AyahActions } from '../AyahActions';
import { ayahMenuText } from '../text/ayahMenu';
import { sharePictureText } from '../text/sharePicture';
import { blend, contrast, withAlpha } from '../../../theme/contrast';
import { statusInk } from '../../../theme/status';
import { useJariya } from '../../../theme/theme';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { tick: jest.fn(), select: jest.fn(), success: jest.fn(), warn: jest.fn() } }));
jest.mock('../../mvp', () => ({ inMvp: jest.fn(() => false) }));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(() => 'L1'),
  useChapters: jest.fn(() => ({
    data: [{ id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'الفاتحة', revelationPlace: 'makkah', versesCount: 7 }],
  })),
  useMarkDone: jest.fn(() => ({ mutate: jest.fn() })),
  useRecitation: jest.fn(() => ({ data: [{ verseKey: '1:1' }], error: null, refetch: jest.fn() })),
  useDailyPortion: jest.fn(() => ({ data: { portion: { keys: ['1:1'], done: [] } } })),
}));
jest.mock('../useNowPlayingMeta', () => ({ useNowPlayingMeta: () => ({}) }));
jest.mock('../useVerse', () => ({
  ...jest.requireActual('../useVerse'),
  useVerse: () => ({ verse: { verseKey: '1:1', verseNumber: 1, textUthmani: 'بِسْمِ ٱللَّهِ', translations: [] }, settled: true }),
}));
jest.mock('../AyahShareCard', () => ({
  AyahShareCard: () => null,
  shareAyahCard: jest.fn(),
  shareAyahPicture: jest.fn(async () => true),
  saveAyahPicture: jest.fn(async () => 'saved'),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('../../../audio/player', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { create } = require('zustand');
  return { usePlayer: create(() => ({ playChapter: jest.fn() })) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Node = { props?: Record<string, unknown>; children?: (Node | string)[] | null } | string | null;

/** Every string the sheet shows or speaks, in screen order. */
function words(node: Node | Node[], out: string[] = []): string[] {
  if (node == null) return out;
  if (Array.isArray(node)) {
    node.forEach((n) => words(n, out));
    return out;
  }
  if (typeof node === 'string') {
    out.push(node);
    return out;
  }
  const label = node.props?.accessibilityLabel;
  if (typeof label === 'string') out.push(label);
  const kids = node.children ?? [];
  if (kids.length && kids.every((k) => typeof k === 'string')) out.push(kids.join(''));
  else kids.forEach((k) => words(k, out));
  return out;
}

beforeEach(() => {
  (inMvp as jest.Mock).mockReturnValue(false);
  (router.push as jest.Mock).mockClear();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../../../state/bookmarks').useBookmarks.getState().clear();
});

describe('AyahActions', () => {
  it('saves the share card to Photos from its own button and says so', async () => {
    const { saveAyahPicture } = jest.requireMock('../AyahShareCard') as { saveAyahPicture: jest.Mock };
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save to Photos' }));
    expect(saveAyahPicture).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Saved to Photos' })).toBeTruthy();
  });

  it('asks to open Settings when adding photos is not allowed', async () => {
    const { saveAyahPicture } = jest.requireMock('../AyahShareCard') as { saveAyahPicture: jest.Mock };
    saveAyahPicture.mockResolvedValueOnce('denied');
    const alert = jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save to Photos' }));
    await screen.findByRole('button', { name: 'Save to Photos' });
    expect(alert).toHaveBeenCalledWith('Allow Jariya to add photos', expect.any(String), expect.any(Array));
    alert.mockRestore();
  });

  it('shares the card picture from the Share button under it', async () => {
    const { shareAyahPicture } = jest.requireMock('../AyahShareCard') as { shareAyahPicture: jest.Mock };
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByTestId('share-card-share'));
    expect(shareAyahPicture).toHaveBeenCalled();
    shareAyahPicture.mockClear();
  });

  it('is headed What you can do with this ayah, over the surah name and ayah number', async () => {
    await render(<AyahActions verseKey="1:1" />);
    expect(screen.getByRole('header', { name: 'What you can do with this ayah' })).toBeTruthy();
    expect(screen.getByText(copy.ayahRef('Al-Fatihah', 1))).toBeTruthy();
  });

  it('Practice Ayah in Playground is absent outside the MVP gate and present inside it', async () => {
    const first = await render(<AyahActions verseKey="1:1" />);
    expect(screen.queryByText(copy.practiceInPlayground)).toBeNull();
    await first.unmount();
    (inMvp as jest.Mock).mockImplementation((k: string) => k === 'playground');
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByText(copy.practiceInPlayground));
    expect(router.push).toHaveBeenCalledWith('/practice/playground?chapter=1&verse=1&start=quiz');
  });

  it('opens with the four-button quick row (Save, Copy, Share, Note), each at least 60 pt, then the other actions in order, each 48 pt high', async () => {
    await render(<AyahActions verseKey="1:1" />);
    const quick = [copy.saveAyah, copy.copyAyah, copy.shareAyah, copy.noteAdd];
    const rows = [
      copy.highlightAyah,
      copy.playFromHere,
      copy.wordsAndRoots,
      copy.tafsir,
      copy.memoStart,
      copy.copyShareText,
      copy.markDone,
    ];
    const seen = words(screen.toJSON() as Node);
    const at = [...quick, ...rows].map((label) => seen.indexOf(label));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    const row = within(screen.getByTestId('ayah-quick-row'));
    expect(row.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(quick);
    const short = [ayahMenuText.save, ayahMenuText.copy, ayahMenuText.share, ayahMenuText.note];
    for (const word of short) expect(row.getByText(word)).toBeTruthy();
    for (const label of quick) {
      const style = StyleSheet.flatten(screen.getByRole('button', { name: label }).props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(60);
    }
    for (const label of rows) {
      const style = StyleSheet.flatten(screen.getByRole('button', { name: label }).props.style);
      expect(style.minHeight).toBe(48);
    }
  });

  it('the Save button shows its saved state: Saved in the accent tint, and back to Save when pressed again', async () => {
    const j = (await renderHook(() => useJariya())).result.current;
    await render(<AyahActions verseKey="1:1" />);
    const row = within(screen.getByTestId('ayah-quick-row'));
    await fireEvent.press(screen.getByRole('button', { name: copy.saveAyah }));
    expect(row.getByText(ayahMenuText.saved)).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByRole('button', { name: copy.unsaveAyah }).props.style).backgroundColor).toBe(j.tintFill);
    await fireEvent.press(screen.getByRole('button', { name: copy.unsaveAyah }));
    expect(row.getByText(ayahMenuText.save)).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByRole('button', { name: copy.saveAyah }).props.style).backgroundColor).toBeUndefined();
  });

  it('Save this ayah puts this very ayah in Bookmarks, and a second press takes it out', async () => {
    const { useBookmarks } = require('../../../state/bookmarks');
    useBookmarks.getState().clear();
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByRole('button', { name: copy.saveAyah }));
    expect(useBookmarks.getState().isBookmarked('1:1')).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: copy.unsaveAyah }));
    expect(useBookmarks.getState().isBookmarked('1:1')).toBe(false);
  });

  it('Copy text puts the ayah on the clipboard and says Copied on the row', async () => {
    const Clipboard = require('expo-clipboard');
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByRole('button', { name: copy.copyAyah }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledTimes(1);
    expect(Clipboard.setStringAsync.mock.calls[0][0]).toContain('(1:1)');
    expect(screen.getByRole('button', { name: copy.copiedAyah })).toBeTruthy();
  });

  it('Share as picture sends the picture, and falls back to the older share only when it cannot', async () => {
    const card = require('../AyahShareCard');
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByRole('button', { name: copy.shareAyah }));
    expect(card.shareAyahPicture).toHaveBeenCalledTimes(1);
    expect(card.shareAyahCard).not.toHaveBeenCalled();
    card.shareAyahPicture.mockResolvedValueOnce(false);
    await fireEvent.press(screen.getByRole('button', { name: copy.shareAyah }));
    expect(card.shareAyahCard).toHaveBeenCalledTimes(1);
  });

  it('a marker colour marks this ayah in that colour and keeps the menu open; the same colour again clears it', async () => {
    const { useMushafHighlights } = require('../mushafHighlights');
    useMushafHighlights.getState().clear();
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByTestId('ayah-marker-rose'));
    expect(useMushafHighlights.getState().ayahs['1:1']).toBe('rose');
    expect(screen.getByTestId('ayah-marker-rose').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByTestId('ayah-marker-sky'));
    expect(useMushafHighlights.getState().ayahs['1:1']).toBe('sky');
    await fireEvent.press(screen.getByTestId('ayah-marker-sky'));
    expect(useMushafHighlights.getState().ayahs['1:1']).toBeUndefined();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('a note is written, kept for this ayah, shown under the row, and can be deleted', async () => {
    const { useAyahNotes } = require('../ayahNotes');
    useAyahNotes.setState({ notes: {} });
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByRole('button', { name: copy.noteAdd }));
    await fireEvent.changeText(screen.getByTestId('ayah-note-input'), '  Praise before asking.  ');
    await fireEvent.press(screen.getByRole('button', { name: copy.noteSave }));
    expect(useAyahNotes.getState().notes['1:1'].text).toBe('Praise before asking.');
    expect(screen.getByTestId('ayah-note-text')).toBeTruthy();
    expect(screen.queryByTestId('ayah-note-editor')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.noteEdit }));
    await fireEvent.press(screen.getByRole('button', { name: copy.noteDelete }));
    expect(useAyahNotes.getState().notes['1:1']).toBeUndefined();
    expect(screen.getByRole('button', { name: copy.noteAdd })).toBeTruthy();
  });

  it('shows and speaks nothing that is not in copy', async () => {
    await render(<AyahActions verseKey="1:1" />);
    const allowed = new Set<string>([
      copy.ayahActionsTitle,
      copy.ayahRef('Al-Fatihah', 1),
      copy.hifzTitle,
      copy.hifzSurahProgress('Al-Fatihah', 0, 0, 7),
      copy.hifzStatus('new'),
      copy.hifzStageGroup,
      ...['new', 'learning', 'memorized'].flatMap((s) => [copy.hifzStageChip(s), copy.hifzStageSpoken(s)]),
      copy.hifzRepetitions(0, 10),
      ...[3, 5, 10, 20].map((n) => copy.hifzRepTarget(n)),
      copy.hifzRepDecrease,
      copy.hifzRepLog,
      copy.hifzRepRecited,
      copy.hifzLoop(5),
      copy.hifzLoopSpoken(5),
      copy.hifzReviews(0, copy.hifzNotScheduled),
      ...['hard', 'good', 'easy'].flatMap((r) => [copy.hifzRating(r), copy.hifzRateSpoken(r)]),
      copy.saveAyah,
      ...Object.values(ayahMenuText).filter((w) => w !== ayahMenuText.saved),
      ...Object.values(sharePictureText),
      copy.markerColour,
      ...Object.values(copy.markerNames),
      copy.noteAdd,
      copy.highlightAyah,
      copy.playFromHere,
      copy.wordsAndRoots,
      copy.tafsir,
      copy.memoStart,
      copy.copyAyah,
      copy.copyShareText,
      copy.shareAyah,
      copy.markDone,
    ]);
    const stray = words(screen.toJSON() as Node).filter((s) => /[A-Za-z]/.test(s) && !allowed.has(s));
    expect(stray).toEqual([]);
  });

  it('says when the next review is due from copy', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useBookmarks } = require('../../../state/bookmarks');
    await render(<AyahActions verseKey="1:1" />);
    await fireEvent.press(screen.getByTestId('hifz-confidence-hard'));
    expect(screen.getByTestId('hifz-confidence-hard').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('hifz-confidence-easy').props.accessibilityState).toEqual({ selected: false });
    expect(useBookmarks.getState().getMemoDetail('1:1').confidence).toBe('hard');
    expect(screen.getByText(copy.hifzLast('hard'))).toBeTruthy();
    expect(screen.getByText(copy.hifzReviews(1, copy.hifzDueTomorrow))).toBeTruthy();
  });
});

describe('the status pill colour', () => {
  it.each(['memorized', 'learning'] as const)('%s is the fixed status ink on its own wash, not a theme ink', async (status) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../../../state/bookmarks').useBookmarks.getState().setMemoStatus('1:1', status);
    const j = (await renderHook(() => useJariya())).result.current;
    const grounds = [blend(j.sheet, j.bg), blend(j.card, j.bg)];
    const want = statusInk(status, grounds, 4.5, 0.16);
    await render(<AyahActions verseKey="1:1" />);
    const pill = screen.getByTestId('hifz-status-pill');
    const drawn = StyleSheet.flatten(within(pill).getByText(copy.hifzStatus(status)).props.style).color as string;
    expect(drawn).toBe(want);
    expect(StyleSheet.flatten(pill.props.style).backgroundColor).toBe(withAlpha(want, 0.14));
    // goldText is left out: on the default theme it is the same amber as the ladder step, which is not a collapse.
    expect([j.tealInk, j.accent]).not.toContain(drawn);
    expect(drawn).not.toBe(statusInk(status === 'memorized' ? 'learning' : 'memorized', grounds, 4.5, 0.16));
    for (const g of grounds) expect(contrast(drawn, blend(withAlpha(drawn, 0.14), g))).toBeGreaterThanOrEqual(4.5);
  });
});
