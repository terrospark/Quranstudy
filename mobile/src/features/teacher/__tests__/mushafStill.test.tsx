import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as Font from 'expo-font';
import { loadQcfFontsInOrder, MushafFaceGroup } from '../../reader/MushafFace';
import { __resetQcfFontsForTests } from '../../reader/qcfFont';
import { MushafAyah } from '../MushafAyah';

jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), loadAsync: jest.fn(), isLoaded: () => false }));
jest.mock('expo-file-system', () => ({}));

const word = (p: number, page: number) => ({ position: p, location: `1:2:${p}`, charType: 'word', textUthmani: `w${p}`, codeV2: `g${p}`, v2Page: page });
const verse = { verseKey: '1:2', textUthmani: 't', words: [word(1, 1), word(2, 2)] } as never;
const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);
const pass = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });

/** Fonts that arrive only when told to, in the order they were asked for. */
let land: (() => void)[] = [];
beforeEach(() => {
  jest.useFakeTimers();
  __resetQcfFontsForTests();
  land = [];
  (Font.loadAsync as jest.Mock).mockReset().mockImplementation(() => new Promise<void>((r) => { land.push(r); }));
});
afterEach(() => jest.useRealTimers());

describe('Mushaf words never change face on screen', () => {
  it('keeps the text face when the page font comes too late', async () => {
    await render(<MushafAyah verse={verse} />);
    await pass(3000);
    expect(styleOf('w1').fontFamily).toBe('UthmanicHafs');
    expect(styleOf('w1').color).not.toBe('transparent');
    await act(async () => land[0]());
    await pass(100);
    await act(async () => land[1]?.());
    await pass(100);
    expect(screen.queryByText('g1')).toBeNull();
    expect(screen.getByText('w1')).toBeTruthy();
  });

  it('draws nothing visible until every page of the ayah is in, then the printed words together', async () => {
    await render(<MushafAyah verse={verse} />);
    await pass(100);
    expect(styleOf('w1').color).toBe('transparent');
    await act(async () => land[0]());
    await pass(50);
    // One of two pages is not enough: half an ayah in each face is what must not happen.
    expect(screen.queryByText('g1')).toBeNull();
    expect(styleOf('w1').color).toBe('transparent');
    await act(async () => land[1]());
    await pass(50);
    expect(screen.getByText('g1')).toBeTruthy();
    expect(screen.getByText('g2')).toBeTruthy();
  });

  it('draws the printed words at once when their fonts were fetched ahead', async () => {
    (Font.loadAsync as jest.Mock).mockResolvedValue(undefined);
    await act(async () => { await loadQcfFontsInOrder([1, 2]); });
    await render(<MushafAyah verse={verse} />);
    expect(screen.getByText('g1')).toBeTruthy();
    expect(screen.queryByText('w1')).toBeNull();
  });

  it('fetches one page font at a time', async () => {
    void loadQcfFontsInOrder([1, 2, undefined, 1]);
    await pass(10);
    expect(Font.loadAsync).toHaveBeenCalledTimes(1);
    land[0]();
    await pass(10);
    expect(Font.loadAsync).toHaveBeenCalledTimes(2);
  });
});

it('starts the wait when the outer group opens, not when the ayah is first shown', async () => {
  const words = (verse as { words: never[] }).words;
  const card = (open: boolean) => (
    <MushafFaceGroup words={words} showing="1:2">{open ? <MushafAyah verse={verse} /> : null}</MushafFaceGroup>
  );
  const { rerender } = await render(card(false));
  await pass(3000);
  await rerender(card(true));
  // The wait is already over, so the words are there at once and in the face they keep.
  expect(styleOf('w1').color).not.toBe('transparent');
  expect(styleOf('w1').fontFamily).toBe('UthmanicHafs');
});
