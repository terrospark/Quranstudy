import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { copy } from '../../../copy';
import { contrast } from '../../../theme/contrast';
import { ReciteWords, reciteBlocked, reciteStatus } from '../ReciteWords';
import type { ReciteView, ReciteWordState } from '../useReciteSession';
import { uthmanicHafsText as drawn } from '../../reader/uthmanicHafsText';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));

const texts = ['بِسْمِ', 'ٱللَّهِ', 'ٱلرَّحْمَـٰنِ', 'ٱلرَّحِيمِ'];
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

describe('ReciteWords (the hifz test passage)', () => {
  const open = (v: ReciteView) => show(<ReciteWords words={v.words} />);

  it('keeps hidden words out of the tree and names each blank', async () => {
    await open(view(fresh));
    for (const text of texts) expect(screen.queryByText(drawn(text))).toBeNull();
    expect(screen.getByLabelText(copy.reciteCurrentWord(1))).toBeTruthy();
    expect(screen.getByLabelText(copy.reciteHiddenWord(2))).toBeTruthy();
    expect(screen.getByLabelText(copy.reciteHiddenWord(4))).toBeTruthy();
  });

  it('shows said words exactly as received and marks helped ones in words', async () => {
    await open(view(['said', 'helped', 'current', 'hidden']));
    expect(screen.getByText(drawn(texts[0]!))).toBeTruthy();
    expect(screen.getByLabelText(`${texts[1]}, ${copy.reciteHelpedWord}`)).toBeTruthy();
    expect(screen.getByLabelText(copy.reciteCurrentWord(3))).toBeTruthy();
    expect(screen.queryByText(drawn(texts[3]!))).toBeNull();
  });

  it('a word being corrected is shown, boxed, and named as said for the learner', async () => {
    await open(view(['said', 'correcting', 'hidden', 'hidden']));
    expect(screen.getByLabelText(`${texts[1]}, ${copy.reciteCorrectWord(2)}`)).toBeTruthy();
    expect(screen.getByText(drawn(texts[1]!))).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('recite-correcting').props.style).borderWidth).toBe(2);
    expect(screen.queryByText(drawn(texts[2]!))).toBeNull();
  });

  it('a retry word shows amber with the try-again label', async () => {
    await open(view(['said', 'retry', 'hidden', 'hidden']));
    const word = screen.getByLabelText(copy.reciteRetryWord(2));
    expect(screen.queryByLabelText(copy.reciteCurrentWord(2))).toBeNull();
    expect(screen.queryByText(drawn(texts[1]!))).toBeNull();
    const style = StyleSheet.flatten(word.props.style);
    const card = StyleSheet.flatten(screen.getByTestId('recite-ayah-1').props.style).backgroundColor as string;
    // Readable on the card, and dashed (the current word's outline is solid), so it is not colour alone.
    expect(contrast(style.borderColor as string, card)).toBeGreaterThanOrEqual(3);
    expect(style.borderStyle).toBe('dashed');
  });

  it('puts each ayah in its own card, numbered, as the prototype draws the passage', async () => {
    await open(view(fresh));
    expect(screen.getByTestId('recite-ayah-1')).toBeTruthy();
    expect(screen.getByTestId('recite-ayah-number-1', { includeHiddenElements: true })).toBeTruthy();
  });

  it('gives Arabic its line height', async () => {
    await open(view(['said', 'said', 'current', 'hidden']));
    const arabic = styles().filter((s) => s.fontFamily === 'UthmanicHafs');
    expect(arabic.length).toBeGreaterThan(0);
    for (const s of arabic) expect(s.lineHeight as number).toBeGreaterThanOrEqual((s.fontSize as number) * 2.25);
  });
});

describe('reciteStatus and reciteBlocked', () => {
  it('a long quiet spell says listening stopped to save battery', () => {
    expect(reciteStatus(view(['said', 'current', 'hidden', 'hidden'], { stopNote: 'quiet' }), 1).title).toBe(copy.reciteStopQuiet);
  });

  it('the summary lists slips beside the helped count', () => {
    const s = reciteStatus(view(['said', 'helped', 'said', 'said'], { slips: 2, helped: 1, complete: true }), 1);
    expect(s.sub).toBe(copy.reciteHelped(1));
    expect(s.slips).toBe(copy.reciteSlips(2));
  });

  it('says nothing about slips when there were none', () => {
    expect(reciteStatus(view(['said', 'said', 'said', 'said'], { complete: true }), 1).slips).toBeNull();
  });

  it('counts a slip on the first word even before anything is said', () => {
    expect(reciteStatus(view(['retry', 'hidden', 'hidden', 'hidden'], { slips: 1 }), 1).slips).toBe(copy.reciteSlips(1));
  });

  it('explains an unsupported phone and a refused microphone; nothing when ready', () => {
    expect(reciteBlocked('unavailable')).toBe(copy.reciteUnavailable);
    expect(reciteBlocked('denied')).toBe(copy.reciteDenied);
    expect(reciteBlocked('ready')).toBeNull();
  });
});
