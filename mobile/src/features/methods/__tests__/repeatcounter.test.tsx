import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import type { Verse } from '../../../api/types';
import type { MethodStep } from '../methods';
import { RepeatCounter } from '../RepeatCounter';

jest.mock('../../../haptics', () => ({
  haptics: { tick: jest.fn(), complete: jest.fn() },
}));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useIsActive: () => true,
  useGlassOn: () => false,
}));

const verse = (n: number, text: string): Verse => ({
  id: n,
  verseKey: `1:${n}`,
  verseNumber: n,
  textUthmani: text,
  pageNumber: 1,
  juzNumber: 1,
  words: [],
  translations: [],
});
const verses = [verse(1, 'AYAH-ONE-TEXT'), verse(2, 'AYAH-TWO-TEXT')];

const step = (over: Partial<MethodStep> = {}): MethodStep => ({
  kind: 'repeat',
  verseKeys: ['1:1'],
  repeats: 3,
  look: true,
  stage: 'single:1:1',
  ...over,
});

async function setup(props: { step?: MethodStep; count?: number; verses?: Verse[]; failed?: boolean } = {}) {
  const onCount = jest.fn();
  const onNext = jest.fn();
  await render(
    <RepeatCounter
      step={props.step ?? step()}
      count={props.count ?? 0}
      onCount={onCount}
      onNext={onNext}
      verses={props.verses ?? verses}
      failed={props.failed}
    />,
  );
  return { onCount, onNext };
}

const tapTarget = () => screen.getByLabelText(copy.methodTapToCount);

beforeEach(() => jest.clearAllMocks());

describe('RepeatCounter', () => {
  it('while the ayat of a reading step have not loaded, shows a spinner, not a blank card', async () => {
    await setup({ verses: [] });
    expect(screen.getByRole('progressbar')).toBeTruthy();
    // Counting is still possible.
    expect(tapTarget()).toBeTruthy();
  });

  it('when the ayat failed to load, says so instead of staying blank', async () => {
    await setup({ verses: [], failed: true });
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('a covered step needs no ayat and shows no spinner', async () => {
    await setup({ step: step({ look: false }), verses: [] });
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText(copy.methodRepeatMemory)).toBeTruthy();
  });

  it('each tap calls onCount with count + 1', async () => {
    const { onCount } = await setup({ count: 1 });
    await fireEvent.press(tapTarget());
    expect(onCount).toHaveBeenCalledWith(2);
    expect(haptics.tick).toHaveBeenCalledTimes(1);
    expect(haptics.complete).not.toHaveBeenCalled();
  });

  it('completes with a haptic on the tap that reaches the target', async () => {
    const { onCount } = await setup({ count: 2 });
    await fireEvent.press(tapTarget());
    expect(onCount).toHaveBeenCalledWith(3);
    expect(haptics.complete).toHaveBeenCalledTimes(1);
  });

  it('no tap past the target', async () => {
    const { onCount } = await setup({ count: 3 });
    await fireEvent.press(tapTarget());
    expect(onCount).not.toHaveBeenCalled();
    expect(haptics.tick).not.toHaveBeenCalled();
  });

  it('undo goes down, not below 0', async () => {
    const { onCount } = await setup({ count: 2 });
    await fireEvent.press(screen.getByText(copy.methodUndo));
    expect(onCount).toHaveBeenLastCalledWith(1);
  });

  it('undo does nothing at 0', async () => {
    const { onCount } = await setup({ count: 0 });
    await fireEvent.press(screen.getByText(copy.methodUndo));
    expect(onCount).not.toHaveBeenCalled();
  });

  it('shows the ayah when look is true', async () => {
    await setup({ step: step({ look: true }) });
    expect(screen.getByText('AYAH-ONE-TEXT')).toBeTruthy();
    expect(screen.queryByText(copy.methodRepeatMemory)).toBeNull();
  });

  it('ayah text hidden when look is false, one press makes it readable and another hides it', async () => {
    await setup({ step: step({ look: false }) });
    expect(screen.queryByText('AYAH-ONE-TEXT')).toBeNull();
    expect(screen.getByText(copy.methodRepeatMemory)).toBeTruthy();
    const peek = screen.getByLabelText(copy.methodPeek);
    expect(peek.props.accessibilityState).toEqual({ expanded: false });
    await fireEvent.press(peek);
    expect(screen.getByText('AYAH-ONE-TEXT')).toBeTruthy();
    const cover = screen.getByLabelText(copy.methodPeekHide);
    expect(cover.props.accessibilityState).toEqual({ expanded: true });
    await fireEvent.press(cover);
    expect(screen.queryByText('AYAH-ONE-TEXT')).toBeNull();
    expect(screen.getByLabelText(copy.methodPeek)).toBeTruthy();
  });

  it('the peek control is absent when look is true', async () => {
    await setup({ step: step({ look: true }) });
    expect(screen.queryByLabelText(copy.methodPeek)).toBeNull();
    expect(screen.queryByLabelText(copy.methodPeekHide)).toBeNull();
  });

  it('covers again when the count changes', async () => {
    const props = { onCount: jest.fn(), onNext: jest.fn(), verses };
    const view = await render(<RepeatCounter step={step({ look: false })} count={0} {...props} />);
    await fireEvent.press(screen.getByLabelText(copy.methodPeek));
    expect(screen.getByText('AYAH-ONE-TEXT')).toBeTruthy();
    await view.rerender(<RepeatCounter step={step({ look: false })} count={1} {...props} />);
    expect(screen.queryByText('AYAH-ONE-TEXT')).toBeNull();
    expect(screen.getByLabelText(copy.methodPeek)).toBeTruthy();
  });

  it('stays covered after peek, tap, then undo back to the same count', async () => {
    const onNext = jest.fn();
    const Harness = () => {
      const [n, setN] = useState(0);
      return <RepeatCounter step={step({ look: false })} count={n} onCount={setN} onNext={onNext} verses={verses} />;
    };
    await render(<Harness />);
    await fireEvent.press(screen.getByLabelText(copy.methodPeek));
    expect(screen.getByText('AYAH-ONE-TEXT')).toBeTruthy();
    await fireEvent.press(tapTarget());
    expect(screen.queryByText('AYAH-ONE-TEXT')).toBeNull();
    await fireEvent.press(screen.getByText(copy.methodUndo));
    expect(screen.queryByText('AYAH-ONE-TEXT')).toBeNull();
    expect(screen.getByLabelText(copy.methodPeek)).toBeTruthy();
  });

  it('covers again when the step changes', async () => {
    const props = { onCount: jest.fn(), onNext: jest.fn(), verses };
    const view = await render(<RepeatCounter step={step({ look: false })} count={0} {...props} />);
    await fireEvent.press(screen.getByLabelText(copy.methodPeek));
    expect(screen.getByText('AYAH-ONE-TEXT')).toBeTruthy();
    const other = step({ look: false, verseKeys: ['1:2'], stage: 'single:1:2' });
    await view.rerender(<RepeatCounter step={other} count={0} {...props} />);
    expect(screen.queryByText('AYAH-TWO-TEXT')).toBeNull();
    expect(screen.getByLabelText(copy.methodPeek)).toBeTruthy();
  });

  it('the tap target is disabled for accessibility at the target only', async () => {
    await setup({ count: 3 });
    expect(tapTarget().props.accessibilityState).toEqual({ disabled: true });
  });

  it('the tap target is enabled below the target', async () => {
    await setup({ count: 1 });
    expect(tapTarget().props.accessibilityState).toEqual({ disabled: false });
  });

  it('the hint under the circle is hidden from screen readers', async () => {
    await setup();
    expect(screen.queryAllByLabelText(copy.methodTapToCount)).toHaveLength(1);
    expect(screen.queryByText(copy.methodTapToCount)).toBeNull();
  });

  it('shows every ayah of a multi-ayah step, in order', async () => {
    await setup({ step: step({ verseKeys: ['1:1', '1:2'] }) });
    expect(screen.getByText('AYAH-ONE-TEXT')).toBeTruthy();
    expect(screen.getByText('AYAH-TWO-TEXT')).toBeTruthy();
  });

  it('Next is only a quiet link before the target', async () => {
    const early = await setup({ count: 1 });
    const quiet = screen.getByTestId('method-next-quiet');
    expect(screen.queryByTestId('method-next-primary')).toBeNull();
    await fireEvent.press(quiet);
    expect(early.onNext).toHaveBeenCalledTimes(1);
  });

  it('Next is prominent once the target is reached', async () => {
    const { onNext } = await setup({ count: 3 });
    expect(screen.queryByTestId('method-next-quiet')).toBeNull();
    const primary = screen.getByTestId('method-next-primary');
    expect(StyleSheet.flatten(primary.props.style).backgroundColor).toBeTruthy();
    await fireEvent.press(primary);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('the counter announces "n of total"', async () => {
    await setup({ count: 2 });
    expect(tapTarget().props.accessibilityValue).toEqual({ text: copy.methodCount(2, 3) });
    expect(tapTarget().props.accessibilityRole).toBe('button');
    expect(screen.getByText(copy.methodCount(2, 3))).toBeTruthy();
  });

  it('never shows a count above the target', async () => {
    await setup({ count: 9 });
    expect(tapTarget().props.accessibilityValue).toEqual({ text: copy.methodCount(3, 3) });
  });

  it('the tap target is at least 96 pt', async () => {
    await setup();
    const s = StyleSheet.flatten(tapTarget().props.style);
    expect(s.width).toBeGreaterThanOrEqual(96);
    expect(s.height).toBeGreaterThanOrEqual(96);
  });
});
