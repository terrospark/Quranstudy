import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useAyahRoots, useWordRoot } from '../../../api/roots';
import type { Verse } from '../../../api/types';
import { copy } from '../../../copy';
import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { readingStyleColors } from '../../../theme/readingStyles';
import { useReaderSettings } from '../readerSettings';
import { threadTint, useRootThread } from '../rootThread';
import { VerseTile } from '../VerseTile';

jest.mock('../follow', () => ({ ...jest.requireActual('../follow'), measureAndReport: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/roots', () => ({ useAyahRoots: jest.fn(), useWordRoot: jest.fn() }));
jest.mock('../../../audio/player', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { create } = require('zustand');
  return { usePlayer: create(() => ({ verseKey: null, word: null, cursor: null, chapter: null, playWord: jest.fn() })) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const word = (position: number) => ({
  position,
  charType: 'word',
  textUthmani: `كلمة${position}`,
  textIndopak: `كلمة${position}`,
  translation: { text: `gloss ${position}`, languageName: 'english' },
  transliteration: { text: `w${position}`, languageName: 'english' },
  audioUrl: null,
  location: `1:5:${position}`,
});
const verse = { verseKey: '1:5', verseNumber: 5, words: [word(1), word(2), word(3)], translations: [] } as unknown as Verse;
const tile = () => <VerseTile verse={verse} fontScale={1} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={() => undefined} />;
const bg = (loc: string) => StyleSheet.flatten(screen.getByTestId(`word-${loc}`).props.style).backgroundColor;
const cell = (n: number) => screen.getByLabelText(`w${n}: gloss ${n}`);

const AYAH = [
  { location: '1:5:1', lemma: 'a', root: { letters: 'ع و ن' } },
  { location: '1:5:2', lemma: 'b', root: { letters: 'ع ب د' } },
  { location: '1:5:3', lemma: 'c', root: { letters: 'ع و ن' } },
];

beforeEach(() => {
  jest.clearAllMocks();
  useRootThread.setState({ loc: null });
  useReaderSettings.setState({ recallMode: false, pronounceOnTap: false, threadHintSeen: false, readerStyle: 'classic' });
  (useWordRoot as jest.Mock).mockImplementation((loc: string) => ({ data: loc ? { location: loc, root: { letters: 'ع و ن' } } : undefined }));
  (useAyahRoots as jest.Mock).mockImplementation((_k: string, enabled = true) => ({ data: enabled ? AYAH : undefined }));
});

describe('root threads', () => {
  it('touching a word lights the words in the ayah that share its root', async () => {
    await render(tile());
    const resting = bg('1:5:2');
    await fireEvent.press(cell(1));
    expect(router.push).not.toHaveBeenCalled();
    expect(bg('1:5:1')).not.toBe(resting);
    expect(bg('1:5:3')).not.toBe(resting);
    expect(bg('1:5:2')).toBe(resting);
    expect(screen.getByLabelText('w3: gloss 3').props.accessibilityHint).toBe(copy.rootThreadHint);
    expect(screen.getByLabelText('w2: gloss 2').props.accessibilityHint).toBeUndefined();
    // The touched word is the origin, not a relative of itself: its hint says a second tap opens more.
    expect(screen.getByLabelText('w1: gloss 1').props.accessibilityHint).toBe(copy.wordTapAgain);
    expect(bg('1:5:1')).not.toBe(bg('1:5:3'));
  });

  it('a word with no root lights nothing and asks for no ayah roots', async () => {
    (useWordRoot as jest.Mock).mockImplementation((loc: string) => ({ data: loc ? { location: loc, root: null } : undefined }));
    await render(tile());
    const resting = bg('1:5:2');
    await fireEvent.press(cell(1));
    for (const call of (useAyahRoots as jest.Mock).mock.calls) expect(call[1]).toBe(false);
    expect(bg('1:5:3')).toBe(resting);
    expect(bg('1:5:1')).toBe(resting);
  });

  it('a failed roots request lights nothing and shows no error', async () => {
    (useWordRoot as jest.Mock).mockImplementation(() => ({ data: undefined, error: new Error('down') }));
    (useAyahRoots as jest.Mock).mockImplementation(() => ({ data: undefined, error: new Error('down') }));
    await render(tile());
    const resting = bg('1:5:2');
    await fireEvent.press(cell(1));
    expect(bg('1:5:1')).toBe(resting);
    expect(bg('1:5:3')).toBe(resting);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(copy.retry)).toBeNull();
  });

  it('touching the open word again opens its word sheet; closing the word clears the thread', async () => {
    await render(tile());
    const resting = bg('1:5:2');
    await fireEvent.press(cell(1));
    expect(useRootThread.getState().loc).toBe('1:5:1');
    expect(screen.getByTestId('word-focus-1:5')).toBeTruthy();
    await fireEvent.press(cell(1));
    expect(router.push).toHaveBeenCalledWith('/reader/word?loc=1:5:1');
    expect(useRootThread.getState().loc).toBe('1:5:1');
    await fireEvent.press(screen.getByRole('button', { name: copy.wordFocusClose }));
    expect(useRootThread.getState().loc).toBeNull();
    expect(screen.queryByTestId('word-focus-1:5')).toBeNull();
    expect(bg('1:5:3')).toBe(resting);
  });

  it('the open word offers More, which opens its word sheet', async () => {
    await render(tile());
    await fireEvent.press(cell(2));
    await fireEvent.press(screen.getByRole('button', { name: copy.wordMoreLabel('w2') }));
    expect(router.push).toHaveBeenCalledWith('/reader/word?loc=1:5:2');
  });

  it('touching another word moves the thread, and the first touch retires the hint', async () => {
    await render(tile());
    expect(useReaderSettings.getState().threadHintSeen).toBe(false);
    await fireEvent.press(cell(1));
    expect(useReaderSettings.getState().threadHintSeen).toBe(true);
    await fireEvent.press(cell(2));
    expect(useRootThread.getState().loc).toBe('1:5:2');
    await act(async () => useRootThread.getState().clear());
    expect(useRootThread.getState().loc).toBeNull();
  });

  it('recall mode and pronounce-on-tap do not start a thread', async () => {
    useReaderSettings.setState({ pronounceOnTap: true });
    await render(<VerseTile verse={verse} fontScale={1} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={() => undefined} pronounceOnTap />);
    await fireEvent.press(cell(1));
    expect(useRootThread.getState().loc).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each(['classic', 'paper', 'easy', 'night', 'highContrast'] as const)('thread tints keep the %s page text at 4.5:1 in light and dark', (style) => {
    const themes = (['lapis', 'noor', 'nightGold', 'paper'] as const).flatMap((f) => [palette(f, false), palette(f, true)]);
    for (const j of themes) {
      const colors = readingStyleColors(style, j);
      const text = style === 'classic' ? j.ink : colors.text;
      for (const origin of [false, true]) {
        expect(contrast(text, threadTint(j, colors.background, origin))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
