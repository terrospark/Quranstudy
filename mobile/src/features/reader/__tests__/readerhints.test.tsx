import { I18nManager } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DONE_MS, QUIET_MS, hintDid, resetAllHints, useHints, type HintId } from '../../hints';
import { ReaderDock } from '../dock';
import type { DockSlot } from '../dock/anchorX';
import { dockSlotCenter } from '../dock/anchorX';
import { ReaderTips } from '../ReaderTips';
import { draw as drawIn } from '../dock/__fixtures__/harness';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));

const ALL: HintId[] = ['reader.ayah', 'reader.listen', 'reader.mode', 'reader.surah', 'reader.page', 'reader.voice'];
const HIDDEN = { includeHiddenElements: true };
const SLOTS: DockSlot[] = ['first', 'meaning', 'play', 'panel', 'listen'];
const DOCK = { bottom: 88, barWidth: 366, slots: SLOTS, rail: false, micShown: true };

type Props = React.ComponentProps<typeof ReaderTips>;
const tips = (over: Partial<Props> = {}): Props => ({
  quiet: true,
  eligible: ALL,
  dock: DOCK,
  headerBottom: 120,
  ...over,
});

const frame = {
  initialMetrics: { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } },
};
const draw = (ui: React.ReactElement) => render(<SafeAreaProvider {...frame}>{ui}</SafeAreaProvider>);

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  resetAllHints();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('ReaderTips', () => {
  it('shows the first hint after a quiet moment, then the next once the first is done', async () => {
    const onHint = jest.fn();
    await draw(<ReaderTips {...tips({ onHint })} />);
    expect(screen.queryByTestId('hint-reader.ayah')).toBeNull();
    await advance(QUIET_MS);
    expect(screen.getByTestId('hint-reader.ayah')).toBeTruthy();
    expect(screen.getByText('Tap any ayah')).toBeTruthy();
    expect(onHint).toHaveBeenLastCalledWith('reader.ayah');

    await act(async () => hintDid('reader.ayah'));
    expect(onHint).toHaveBeenLastCalledWith(null);
    await advance(DONE_MS);
    await advance(QUIET_MS);
    expect(screen.getByTestId('hint-reader.listen')).toBeTruthy();
    expect(onHint).toHaveBeenLastCalledWith('reader.listen');
  });

  it('Not now ends the hints for this visit and counts one skip', async () => {
    await draw(<ReaderTips {...tips()} />);
    await advance(QUIET_MS);
    await fireEvent.press(screen.getByTestId('hint-reader.ayah-not-now'));
    await advance(QUIET_MS * 3);
    expect(screen.queryByTestId('hint-reader.ayah')).toBeNull();
    expect(screen.queryByTestId('hint-reader.listen')).toBeNull();
    expect(useHints.getState().skips['reader.ayah']).toBe(1);
  });

  it('never shows a hint that is not eligible', async () => {
    const eligible = ALL.filter((id) => id !== 'reader.voice');
    await draw(<ReaderTips {...tips({ eligible })} />);
    for (const id of eligible) hintDid(id);
    await advance(QUIET_MS * 3);
    expect(screen.queryByTestId('hint-reader.voice')).toBeNull();
    expect(screen.queryByTestId('hint-reader.ayah')).toBeNull();
  });

  it('waits while the person is busy, without counting it as a skip, and comes back after a quiet moment', async () => {
    const view = await draw(<ReaderTips {...tips({ quiet: false })} />);
    await advance(QUIET_MS * 3);
    expect(screen.queryByTestId('hint-reader.ayah')).toBeNull();
    expect(useHints.getState().skips['reader.ayah']).toBeUndefined();
    await view.rerender(
      <SafeAreaProvider {...frame}>
        <ReaderTips {...tips({ quiet: true })} />
      </SafeAreaProvider>,
    );
    await advance(QUIET_MS);
    expect(screen.getByTestId('hint-reader.ayah')).toBeTruthy();
  });

  it('gives the surah hint no pointer', async () => {
    for (const id of ['reader.ayah', 'reader.listen', 'reader.page', 'reader.voice', 'reader.mode'] as HintId[]) hintDid(id);
    // Only the surah hint is left.
    await draw(<ReaderTips {...tips()} />);
    await advance(QUIET_MS);
    expect(screen.getByTestId('hint-reader.surah')).toBeTruthy();
    expect(screen.queryByTestId('hint-reader.surah-arrow')).toBeNull();
  });

  it('points the listen hint at the Play slot', async () => {
    hintDid('reader.ayah');
    await draw(<ReaderTips {...tips()} />);
    await advance(QUIET_MS);
    expect(screen.getByTestId('hint-reader.listen-arrow')).toBeTruthy();
  });

  describe('the pointer under the dock slots', () => {
    const slots: DockSlot[] = ['first', 'meaning', 'play', 'panel'];
    const play = dockSlotCenter('play', slots, DOCK.barWidth)!;
    const flatOf = (el: { props: { style?: unknown } }) => Object.assign({}, ...[el.props.style].flat(5).filter(Boolean));
    afterEach(() => {
      I18nManager.isRTL = false;
    });

    const tip = async (rtl: boolean) => {
      I18nManager.isRTL = rtl;
      hintDid('reader.ayah');
      await draw(<ReaderTips {...tips({ dock: { ...DOCK, slots } })} />);
      await advance(QUIET_MS);
      return {
        width: flatOf(screen.getByTestId('hint-reader.listen')).width as number,
        at: flatOf(screen.getByTestId('hint-reader.listen-arrow-tip')).marginStart as number,
      };
    };

    // 6 is half the 12pt arrow; the bubble and the bar share a centre.
    it('sits over Play from the left in a left-to-right layout', async () => {
      const { width, at } = await tip(false);
      expect(at).toBeCloseTo(width / 2 + (play - DOCK.barWidth / 2) - 6);
    });

    it('is mirrored in a right-to-left layout, where the dock slots run the other way', async () => {
      const { width, at } = await tip(true);
      expect(at).toBeCloseTo(width / 2 + (DOCK.barWidth - play - DOCK.barWidth / 2) - 6);
      expect(at).not.toBeCloseTo(width / 2 + (play - DOCK.barWidth / 2) - 6);
    });
  });

  it('draws no pointer next to the rail', async () => {
    hintDid('reader.ayah');
    await draw(<ReaderTips {...tips({ dock: { ...DOCK, rail: true } })} />);
    await advance(QUIET_MS);
    expect(screen.getByTestId('hint-reader.listen')).toBeTruthy();
    expect(screen.queryByTestId('hint-reader.listen-arrow')).toBeNull();
  });

  it('gives the mode hint a centred pointer on top, under the header', async () => {
    hintDid('reader.ayah');
    hintDid('reader.listen');
    await draw(<ReaderTips {...tips()} />);
    await advance(QUIET_MS);
    expect(screen.getByTestId('hint-reader.mode-arrow')).toBeTruthy();
  });
});

describe('the dock and its hints', () => {
  const dock = (hinted: React.ComponentProps<typeof ReaderDock>['hinted']) =>
    drawIn(
      <ReaderDock
        motion="pages"
        onToggleMotion={() => {}}
        meaningOn={false}
        onToggleMeaning={() => {}}
        playState="idle"
        onPlayPause={() => {}}
        panelOpen={false}
        onTogglePanel={() => {}}
        onListen={() => {}}
        micAvailable
        onMic={() => {}}
        hinted={hinted}
      />,
      'light',
    );

  it('puts the ring around Play only', async () => {
    await dock('play');
    expect(screen.getAllByTestId('hint-pulse-ring', HIDDEN)).toHaveLength(1);
    const wrapper = screen.getByTestId('dock-play', HIDDEN).parent!;
    expect(within(wrapper).getByTestId('hint-pulse-ring', HIDDEN)).toBeTruthy();
  });

  it('draws no ring when nothing is hinted', async () => {
    await dock(null);
    expect(screen.queryByTestId('hint-pulse-ring', HIDDEN)).toBeNull();
  });
});
