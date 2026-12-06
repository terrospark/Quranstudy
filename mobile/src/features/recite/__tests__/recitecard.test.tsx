import type { ReactElement } from 'react';
import { Linking, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { copy } from '../../../copy';
import { contrast } from '../../../theme/contrast';
import { ReciteCard, ayahProgress } from '../ReciteCard';
import { ReciteCardSwift } from '../swift/ReciteCardSwift';
import type { RecitePassage } from '../useRecitePassage';
import type { ReciteView, ReciteWordState } from '../useReciteSession';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));

const texts = ['بِسْمِ', 'ٱللَّهِ', 'ٱلرَّحْمَـٰنِ', 'ٱلرَّحِيمِ'];
const passage: RecitePassage = {
  chapter: 1,
  surahName: 'Al-Fatihah',
  from: 1,
  to: 1,
  ayat: [{ verseKey: '1:1', number: 1, words: texts.map((text, i) => ({ text, key: `1:1:${i + 1}`, audioUrl: null })) }],
};
const view = (states: ReciteWordState[], over: Partial<ReciteView> = {}): ReciteView => ({
  support: 'ready',
  listening: false,
  words: texts.map((text, i) => ({ key: `1:1:${i + 1}`, text, ayah: 1, state: states[i] ?? 'hidden', slipped: false, paused: false, corrected: false })),
  said: states.filter((s) => s === 'said' || s === 'helped').length,
  total: texts.length,
  helped: states.filter((s) => s === 'helped').length,
  slips: 0,
  complete: false,
  stopNote: null,
  tries: 0,
  toggle: jest.fn(),
  peek: jest.fn(),
  restart: jest.fn(),
  ...over,
});
const fresh: ReciteWordState[] = ['current', 'hidden', 'hidden', 'hidden'];
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

type Node = { props?: { style?: unknown }; children?: unknown[] | null };
/** Every flattened style in the rendered tree. */
function styles(): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const n = node as Node;
    if (n.props?.style) out.push(StyleSheet.flatten(n.props.style as never) as Record<string, unknown>);
    (n.children ?? []).forEach(walk);
  };
  walk(screen.toJSON());
  return out;
}

describe.each([
  ['native', ReciteCard],
  ['SwiftUI', ReciteCardSwift],
])('Recite card (%s)', (_name, Card) => {
  const open = async (v: ReciteView, onReview = jest.fn()) => {
    await show(<Card view={v} passage={passage} onReview={onReview} />);
    return { v, onReview };
  };

  it('names the passage and says what to do', async () => {
    await open(view(fresh));
    expect(screen.getByText('Al-Fatihah · 1')).toBeTruthy();
    expect(screen.getByText(copy.reciteBody)).toBeTruthy();
    expect(screen.getByText(copy.reciteReady)).toBeTruthy();
    expect(screen.getByText(copy.reciteTapMic)).toBeTruthy();
  });

  it('shows a range when the passage has more than one ayah', async () => {
    await show(<Card view={view(fresh)} passage={{ ...passage, to: 7 }} onReview={jest.fn()} />);
    expect(screen.getByText('Al-Fatihah · 1–7')).toBeTruthy();
  });

  it('keeps hidden words out of the tree and names each blank', async () => {
    await open(view(fresh));
    for (const text of texts) expect(screen.queryByText(text)).toBeNull();
    expect(screen.getByLabelText(copy.reciteCurrentWord(1))).toBeTruthy();
    expect(screen.getByLabelText(copy.reciteHiddenWord(2))).toBeTruthy();
    expect(screen.getByLabelText(copy.reciteHiddenWord(4))).toBeTruthy();
  });

  it('shows said words exactly as received and marks helped ones in words', async () => {
    await open(view(['said', 'helped', 'current', 'hidden']));
    expect(screen.getByText(texts[0]!)).toBeTruthy();
    expect(screen.getByLabelText(`${texts[1]}, ${copy.reciteHelpedWord}`)).toBeTruthy();
    expect(screen.getByLabelText(copy.reciteCurrentWord(3))).toBeTruthy();
    expect(screen.queryByText(texts[3]!)).toBeNull();
  });

  it('a word being corrected is shown, boxed, and named as said for the learner', async () => {
    await open(view(['said', 'correcting', 'hidden', 'hidden']));
    expect(screen.getByLabelText(`${texts[1]}, ${copy.reciteCorrectWord(2)}`)).toBeTruthy();
    expect(screen.getByText(texts[1]!)).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('recite-correcting').props.style).borderWidth).toBe(2);
    expect(screen.queryByText(texts[2]!)).toBeNull();
  });

  it('a long quiet spell says listening stopped to save battery', async () => {
    await open(view(['said', 'current', 'hidden', 'hidden'], { stopNote: 'quiet' }));
    expect(screen.getByText(copy.reciteStopQuiet)).toBeTruthy();
  });

  it('a retry word shows amber with the try-again label', async () => {
    await open(view(['said', 'retry', 'hidden', 'hidden']));
    const word = screen.getByLabelText(copy.reciteRetryWord(2));
    expect(screen.queryByLabelText(copy.reciteCurrentWord(2))).toBeNull();
    expect(screen.queryByText(texts[1]!)).toBeNull();
    const style = StyleSheet.flatten(word.props.style);
    const card = StyleSheet.flatten(screen.getByTestId('recite-ayah-1').props.style).backgroundColor as string;
    // Readable on the card, and dashed (the current word's outline is solid), so it is not colour alone.
    expect(contrast(style.borderColor as string, card)).toBeGreaterThanOrEqual(3);
    expect(style.borderStyle).toBe('dashed');
  });

  it('the summary lists slips beside the helped count', async () => {
    await open(view(['said', 'helped', 'said', 'said'], { slips: 2, helped: 1, complete: true }));
    expect(screen.getByText(copy.reciteHelped(1))).toBeTruthy();
    expect(screen.getByText(copy.reciteSlips(2))).toBeTruthy();
  });

  it('says nothing about slips when there were none, or while listening', async () => {
    await open(view(['said', 'said', 'said', 'said'], { complete: true }));
    expect(screen.queryByText(copy.reciteSlips(0))).toBeNull();
    expect(screen.queryByText(copy.reciteSlips(1))).toBeNull();
    await screen.unmount();
    await open(view(['said', 'said', 'current', 'hidden'], { slips: 1, listening: true }));
    expect(screen.queryByText(copy.reciteSlips(1))).toBeNull();
  });

  it('shows the slips line when the learner pauses after a slip on the first word', async () => {
    // Nothing said yet, word 1 is amber: the status is still "Ready", and the slip is still counted.
    await open(view(['retry', 'hidden', 'hidden', 'hidden'], { slips: 1 }));
    expect(screen.getByLabelText(copy.reciteRetryWord(1))).toBeTruthy();
    expect(screen.getByText(copy.reciteSlips(1))).toBeTruthy();
  });

  it('no download button exists', async () => {
    await open(view(fresh));
    expect(screen.queryByRole('button', { name: /download/i })).toBeNull();
    expect(Object.keys(copy)).not.toContain('reciteDownload');
    expect(Object.keys(copy)).not.toContain('reciteNeedsDownload');
  });

  it('puts each ayah in its own card, numbered, as the prototype draws the passage', async () => {
    await open(view(fresh));
    expect(screen.getByTestId('recite-ayah-1')).toBeTruthy();
    expect(screen.getByTestId('recite-ayah-number-1', { includeHiddenElements: true })).toBeTruthy();
  });

  it('gives Arabic its line height', async () => {
    await open(view(['said', 'said', 'current', 'hidden']));
    const arabic = styles().filter((s) => s.fontFamily === 'AmiriQuran');
    expect(arabic.length).toBeGreaterThan(0);
    for (const s of arabic) expect(s.lineHeight as number).toBeGreaterThanOrEqual((s.fontSize as number) * 2.25);
  });

  it('says it is listening and how far the learner is', async () => {
    await open(view(['said', 'current', 'hidden', 'hidden'], { listening: true }));
    expect(screen.getByText(copy.reciteListening)).toBeTruthy();
    expect(screen.getByText(copy.reciteProgress(1, 4))).toBeTruthy();
  });

  it('shows progress and help when paused part-way', async () => {
    await open(view(['said', 'helped', 'current', 'hidden']));
    expect(screen.getByText(copy.reciteProgress(2, 4))).toBeTruthy();
    expect(screen.getByText(copy.reciteHelped(1))).toBeTruthy();
    await screen.unmount();
    await open(view(['said', 'said', 'current', 'hidden']));
    expect(screen.getByText(copy.reciteNoHelp)).toBeTruthy();
  });

  it('starts through the microphone button', async () => {
    const { v } = await open(view(fresh));
    await press(copy.reciteStart);
    expect(v.toggle).toHaveBeenCalledTimes(1);
  });

  it('stops through the same button while listening', async () => {
    const { v } = await open(view(fresh, { listening: true }));
    expect(screen.queryByRole('button', { name: copy.reciteStart })).toBeNull();
    await press(copy.reciteStop);
    expect(v.toggle).toHaveBeenCalledTimes(1);
  });

  it('shows a word on request', async () => {
    const { v } = await open(view(fresh));
    await press(copy.reciteShowWord);
    expect(v.peek).toHaveBeenCalledTimes(1);
  });

  it('offers to start again once every word is out', async () => {
    const { v } = await open(view(['said', 'said', 'helped', 'said'], { complete: true }));
    expect(screen.getByText(copy.reciteAllDone(1))).toBeTruthy();
    expect(screen.getByText(copy.reciteHelped(1))).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.reciteShowWord })).toBeNull();
    expect(screen.queryByRole('button', { name: copy.reciteStart })).toBeNull();
    await press(copy.reciteStartAgain);
    expect(v.restart).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['interrupted', copy.reciteStopInterrupted],
    ['audio', copy.reciteStopped],
    ['model', copy.reciteStopped],
    ['start-failed', copy.reciteStartFailed],
  ] as const)('says why listening stopped (%s) and how to carry on', async (stopNote, text) => {
    await open(view(['said', 'current'], { stopNote }));
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.reciteStart })).toBeTruthy();
  });

  it('says nothing about a stop while listening or once complete', async () => {
    await open(view(['said', 'current'], { stopNote: 'audio', listening: true }));
    expect(screen.queryByText(copy.reciteStopped)).toBeNull();
    expect(screen.getByText(copy.reciteListening)).toBeTruthy();
  });

  it('tells the learner their voice stays on the phone whenever the microphone shows', async () => {
    await open(view(fresh));
    expect(screen.getByText(copy.recitePrivacy)).toBeTruthy();
  });

  it('waits quietly while the phone is being asked', async () => {
    await open(view(fresh, { support: 'checking' }));
    expect(screen.getByRole('progressbar', { name: copy.grammarLoading })).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.reciteStart })).toBeNull();
  });

  it('explains when the phone cannot follow recitation and still offers review', async () => {
    const { onReview } = await open(view(fresh, { support: 'unavailable' }));
    expect(screen.getByText(copy.reciteUnavailable)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.reciteStart })).toBeNull();
    expect(screen.queryByText(copy.recitePrivacy)).toBeNull();
    expect(screen.queryByLabelText(copy.reciteCurrentWord(1))).toBeNull();
    await press(copy.nextUpReviewCta);
    expect(onReview).toHaveBeenCalledTimes(1);
  });

  it('points to Settings when the microphone was refused', async () => {
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    const { onReview } = await open(view(fresh, { support: 'denied' }));
    expect(screen.getByText(copy.reciteDenied)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.reciteStart })).toBeNull();
    await press(copy.reciteOpenSettings);
    expect(settings).toHaveBeenCalledTimes(1);
    await press(copy.nextUpReviewCta);
    expect(onReview).toHaveBeenCalledTimes(1);
    settings.mockRestore();
  });
});

describe('Recite card (native) sizes', () => {
  it('draws the microphone as a 60-point circle', async () => {
    await show(<ReciteCard view={view(fresh)} passage={passage} onReview={jest.fn()} />);
    const style = StyleSheet.flatten(screen.getByRole('button', { name: copy.reciteStart }).props.style);
    expect(style).toMatchObject({ width: 60, height: 60, borderRadius: 30 });
  });

  it('keeps every button at 48 points or more', async () => {
    await show(<ReciteCard view={view(fresh)} passage={passage} onReview={jest.fn()} />);
    for (const name of [copy.reciteStart, copy.reciteShowWord]) {
      const style = StyleSheet.flatten(screen.getByRole('button', { name }).props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(48);
    }
  });
});

describe('ayahProgress', () => {
  const w = (ayah: number, state: ReciteWordState) => ({ key: `${ayah}-${Math.random()}`, text: 'x', ayah, state, slipped: false, paused: false, corrected: false });

  it('counts said and helped words per ayah, in passage order', () => {
    expect(
      ayahProgress([w(1, 'said'), w(1, 'helped'), w(1, 'current'), w(2, 'hidden'), w(2, 'hidden')]),
    ).toEqual([
      { ayah: 1, said: 2, total: 3 },
      { ayah: 2, said: 0, total: 2 },
    ]);
  });

  it('is empty for no words', () => {
    expect(ayahProgress([])).toEqual([]);
  });
});
