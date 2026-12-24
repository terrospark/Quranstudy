import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTips } from '../../../state/tips';
import { HOLD_DONE_MS, ReaderTips } from '../ReaderTips';
import { CARD_GAP, EDGE, holeFor, overlaps, pageBand, placeCard, trimHole, type Rect } from '../guide/place';
import { GUIDE_STEPS, guideSteps, stepIndex } from '../guide/steps';
import { useGuideTargets, type GuideNode, type GuideTargetId } from '../guide/targets';
import { shellText } from '../text/shell';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const phone = { width: 390, height: 844 };
const insets = { top: 47, bottom: 34 };
const card = { width: 360, height: 190 };

describe('where the guide puts its window and card', () => {
  it('pads a control into a window, a circle for a round button, and nothing for one off screen', () => {
    expect(holeFor({ x: 160, y: 700, width: 60, height: 60 }, phone)).toEqual({ x: 154, y: 694, width: 72, height: 72, radius: 36 });
    expect(holeFor({ x: 20, y: 60, width: 200, height: 40 }, phone)?.radius).toBe(18);
    expect(holeFor(null, phone)).toBeNull();
    expect(holeFor({ x: 500, y: 100, width: 40, height: 40 }, phone)).toBeNull();
  });

  it('puts the card below a control near the top and above one near the bottom, never over it', () => {
    const top = holeFor({ x: 100, y: 60, width: 190, height: 36 }, phone)!;
    const low = holeFor({ x: 160, y: 740, width: 60, height: 60 }, phone)!;
    const under = placeCard(top, card, phone, insets);
    const over = placeCard(low, card, phone, insets);
    expect(under.side).toBe('below');
    expect(under.top).toBe(top.y + top.height + CARD_GAP);
    expect(over.side).toBe('above');
    expect(over.top + card.height + CARD_GAP).toBe(low.y);
    for (const [hole, place] of [[top, under], [low, over]] as const) {
      expect(overlaps(hole, { x: place.left, y: place.top, ...card })).toBe(false);
      expect(place.left).toBeGreaterThanOrEqual(EDGE);
      expect(place.left + card.width).toBeLessThanOrEqual(phone.width - EDGE);
    }
  });

  it('keeps the card inside the screen beside a control at its edge', () => {
    const corner = holeFor({ x: 340, y: 60, width: 40, height: 40 }, phone)!;
    const place = placeCard(corner, card, phone, insets);
    expect(place.left + card.width).toBeLessThanOrEqual(phone.width - EDGE);
    expect(overlaps(corner, { x: place.left, y: place.top, ...card })).toBe(false);
  });

  it('centres the card when there is nothing to point at', () => {
    expect(placeCard(null, card, phone, insets)).toEqual({ top: (844 - 190) / 2, left: 15, side: 'center' });
  });

  it('shortens a window too tall to leave the card room, so they never overlap', () => {
    const tall = { x: 12, y: 100, width: 366, height: 640, radius: 18 };
    const trimmed = trimHole(tall, card, phone, insets)!;
    expect(trimmed.y).toBe(100);
    const place = placeCard(trimmed, card, phone, insets);
    expect(overlaps(trimmed, { x: place.left, y: place.top, ...card })).toBe(false);
    expect(place.top + card.height).toBeLessThanOrEqual(phone.height - insets.bottom - EDGE);
    expect(trimHole(null, card, phone, insets)).toBeNull();
  });

  it('lights a band of the page between the header and the dock, clear of both', () => {
    const header: Rect = { x: 100, y: 50, width: 190, height: 40 };
    const dock: Rect = { x: 20, y: 720, width: 350, height: 80 };
    const band = pageBand(phone, insets, [header, dock, null]);
    expect(band.y).toBeGreaterThan(header.y + header.height);
    expect(band.y + band.height).toBeLessThan(dock.y);
    expect(band.x).toBe(12);
    // A rail at the side of a wide screen, its buttons high up, does not push the band about.
    const ipad = { width: 1366, height: 1024 };
    const railMic: Rect = { x: 1290, y: 300, width: 52, height: 52 };
    expect(pageBand(ipad, insets, [railMic])).toEqual(pageBand(ipad, insets, []));
    // On every phone and tablet size the band and its card fit without touching.
    for (const frame of [phone, { width: 320, height: 568 }, { width: 1024, height: 768 }, { width: 844, height: 390 }]) {
      const c = { width: Math.min(frame.width - 24, 360), height: 190 };
      const hole = trimHole(pageBand(frame, insets, [header, dock]), c, frame, insets);
      const place = placeCard(hole, c, frame, insets);
      if (hole) expect(overlaps(hole, { x: place.left, y: place.top, ...c })).toBe(false);
    }
  });
});

describe('which stops the guide makes', () => {
  const all = new Set<GuideTargetId>(['play', 'mode', 'surah', 'panel', 'mic']);

  it('makes every stop when every control is on screen, and drops the mic without voice', () => {
    expect(guideSteps(true, all).map((s) => s.id)).toEqual(GUIDE_STEPS.map((s) => s.id));
    expect(guideSteps(false, all).map((s) => s.id)).not.toContain('mic');
  });

  it('skips a control that is not there (the rail has no Aa Page) but always teaches the page', () => {
    const ids = guideSteps(true, new Set<GuideTargetId>(['play', 'mic'])).map((s) => s.id);
    expect(ids).toEqual(['tap', 'hold', 'play', 'mic']);
  });

  it('moves on to the next stop when the current one goes away', () => {
    const steps = guideSteps(true, new Set<GuideTargetId>(['play', 'mic']));
    expect(stepIndex(steps, 'play')).toBe(2);
    expect(stepIndex(steps, 'surah')).toBe(3);
    expect(stepIndex(guideSteps(true, new Set<GuideTargetId>()), 'mic')).toBe(1);
  });
});

/** A control as the guide sees it: a view that reports where it is. */
function control(rect: Rect): GuideNode {
  return { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => cb(rect.x, rect.y, rect.width, rect.height) } as unknown as GuideNode;
}

const wrap = (el: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, ...phone }, insets: { ...insets, left: 0, right: 0 } }}>{el}</SafeAreaProvider>
);

async function settle() {
  await act(async () => {
    jest.advanceTimersByTime(800);
    await Promise.resolve();
  });
}

describe('the reader guide', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useTips.setState({ seen: [] });
    useGuideTargets.setState({ nodes: {} });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const tip = (i: number) => shellText.tips[i];

  it('walks the page stops with Next and Back, then Got it puts it away for good', async () => {
    await render(wrap(<ReaderTips voice={false} />));
    await settle();
    expect(screen.getByText(tip(0).title)).toBeTruthy();
    expect(screen.getByText(shellText.tipStep(1, 2))).toBeTruthy();
    expect(screen.queryByTestId('reader-tips-back')).toBeNull();
    await fireEvent.press(screen.getByTestId('reader-tips-next'));
    expect(screen.getByText(tip(1).title)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reader-tips-back'));
    expect(screen.getByText(tip(0).title)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reader-tips-next'));
    expect(screen.queryByTestId('reader-tips-skip')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: shellText.gotIt }));
    expect(useTips.getState().seen).toContain('reader');
    expect(screen.queryByTestId('reader-tips')).toBeNull();
  });

  it('tapping the lit lines moves on; the dimmed screen around them does nothing', async () => {
    await render(wrap(<ReaderTips voice={false} />));
    await settle();
    await fireEvent(screen.getByTestId('reader-tips-dim', { includeHiddenElements: true }), 'responderRelease');
    expect(screen.getByText(tip(0).title)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reader-tips-target'));
    expect(screen.getByText(tip(1).title)).toBeTruthy();
  });

  it('asks for a press and hold on the hold stop: a tap is not enough, the hold is', async () => {
    await render(wrap(<ReaderTips voice={false} />));
    await settle();
    await fireEvent.press(screen.getByTestId('reader-tips-next'));
    await fireEvent.press(screen.getByTestId('reader-tips-target'));
    expect(screen.getByText(tip(1).title)).toBeTruthy();
    expect(screen.queryByTestId('reader-tips-hold-done')).toBeNull();
    await fireEvent(screen.getByTestId('reader-tips-target'), 'longPress');
    expect(screen.getByTestId('reader-tips-hold-done')).toBeTruthy();
    expect(screen.getByText(shellText.holdDone)).toBeTruthy();
    // It stays a moment, then the guide moves on by itself (here, to the last stop: it finishes).
    await act(async () => {
      jest.advanceTimersByTime(HOLD_DONE_MS);
    });
    expect(useTips.getState().seen).toContain('reader');
  });

  it('a hold finished and then left with Back does not move the guide on later', async () => {
    useGuideTargets.setState({ nodes: { play: control({ x: 165, y: 720, width: 60, height: 60 }) } });
    await render(wrap(<ReaderTips voice={false} />));
    await settle();
    await fireEvent.press(screen.getByTestId('reader-tips-next'));
    await fireEvent(screen.getByTestId('reader-tips-target'), 'longPress');
    await fireEvent.press(screen.getByTestId('reader-tips-back'));
    await act(async () => {
      jest.advanceTimersByTime(HOLD_DONE_MS * 2);
    });
    expect(screen.getByText(tip(0).title)).toBeTruthy();
    expect(useTips.getState().seen).not.toContain('reader');
  });

  it('lights each control that is on screen, and tapping it moves on without pressing it', async () => {
    useGuideTargets.setState({
      nodes: {
        surah: control({ x: 120, y: 56, width: 150, height: 36 }),
        play: control({ x: 165, y: 720, width: 60, height: 60 }),
        mic: control({ x: 300, y: 640, width: 52, height: 52 }),
      },
    });
    await render(wrap(<ReaderTips voice />));
    await settle();
    expect(screen.getByText(shellText.tipStep(1, 5))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reader-tips-next'));
    await fireEvent.press(screen.getByTestId('reader-tips-next'));
    await settle();
    expect(screen.getByText(tip(2).title)).toBeTruthy();
    const target = screen.getByTestId('reader-tips-target');
    expect(target).toHaveStyle({ left: 159, top: 714, width: 72, height: 72 });
    await fireEvent.press(target);
    await settle();
    expect(screen.getByText(tip(4).title)).toBeTruthy();
    expect(screen.getByTestId('reader-tips-target')).toHaveStyle({ left: 114, top: 50 });
    await fireEvent.press(screen.getByTestId('reader-tips-target'));
    expect(screen.getByText(tip(6).title)).toBeTruthy();
  });

  it('shows the card on its own, with no window, when a control cannot be measured', async () => {
    useGuideTargets.setState({ nodes: { play: {} as GuideNode } });
    await render(wrap(<ReaderTips voice={false} />));
    await settle();
    await fireEvent.press(screen.getByTestId('reader-tips-next'));
    await fireEvent.press(screen.getByTestId('reader-tips-next'));
    await settle();
    expect(screen.getByText(tip(2).title)).toBeTruthy();
    expect(screen.queryByTestId('reader-tips-target')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: shellText.gotIt }));
    expect(useTips.getState().seen).toContain('reader');
  });

  it('Skip tips puts it away from any stop', async () => {
    await render(wrap(<ReaderTips voice={false} />));
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: shellText.skipTips }));
    expect(useTips.getState().seen).toContain('reader');
  });

  it('waits while a sheet is open or the bars are tucked, then comes back at the same stop', async () => {
    const view = await render(wrap(<ReaderTips voice={false} />));
    await settle();
    await fireEvent.press(screen.getByTestId('reader-tips-next'));
    await view.rerender(wrap(<ReaderTips voice={false} hidden />));
    expect(screen.queryByTestId('reader-tips')).toBeNull();
    await view.rerender(wrap(<ReaderTips voice={false} revealed={false} />));
    expect(screen.queryByTestId('reader-tips')).toBeNull();
    await view.rerender(wrap(<ReaderTips voice={false} />));
    await settle();
    expect(screen.getByText(tip(1).title)).toBeTruthy();
  });

  it('stays away once seen', async () => {
    useTips.setState({ seen: ['reader'] });
    await render(wrap(<ReaderTips voice />));
    expect(screen.queryByTestId('reader-tips')).toBeNull();
  });
});
