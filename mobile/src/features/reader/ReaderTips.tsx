import { useEffect, useRef } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { HINTS, hintText, useHint, type HintId } from '../hints';
import { HintBubble } from '../hints/HintBubble';
import { useContentDimensions } from '../../ui/primitives/contentWidth';
import { dockSlotCenter, type DockSlot } from './dock/anchorX';

/** Widest the bubble gets (HintBubble's own cap), the width it keeps from the screen edges, and the rail it clears. */
const BUBBLE_MAX = 420;
const SIDE = 16;
const RAIL = 96;
/** Room between the bubble and the dock or header it belongs to. */
const GAP = 12;
const UNDER_GAP = 8;
/** The pointer keeps this far from the bubble's rounded corners. */
const ARROW_EDGE = 22;
/** The mic's centre from the bar's right edge: 44 wide, 2 in from the end. */
const MIC_FROM_END = 24;

interface Props {
  /** The person is not in the middle of something: no sheet, no selection, chrome showing, nothing playing. */
  quiet: boolean;
  /** The hints this screen can show right now. */
  eligible: readonly HintId[];
  /** Where the dock is, so the bubble sits above it and points at a slot. */
  dock: { bottom: number; barWidth: number; slots: readonly DockSlot[]; rail: boolean; micShown: boolean };
  /** The bottom of the header, so the bubbles that belong to it sit just under. */
  headerBottom: number;
  /** Tells the screen which hint is showing, so the control it points at can breathe. Null when none is. */
  onHint?(id: HintId | null): void;
}

/**
 * The Reader's first-use hints: one at a time, at a quiet moment, pointing at the real control and
 * finishing when it is used. The bubble itself takes touches, the page around it still does.
 */
export function ReaderTips({ quiet, eligible, dock, headerBottom, onHint }: Props) {
  const { hint, phase, progress, notNow, stopAll } = useHint('reader', { eligible, quiet });
  const { width } = useContentDimensions();

  // The control breathes while the hint is up, not through its tick.
  const showing = hint !== null && phase === 'show' ? hint : null;
  const report = useRef(onHint);
  useEffect(() => {
    report.current = onHint;
  });
  useEffect(() => {
    report.current?.(showing);
  }, [showing]);
  useEffect(() => () => report.current?.(null), []);

  if (!hint) return null;
  const def = HINTS.find((h) => h.id === hint);
  if (!def) return null;
  const text = hintText(hint);
  const under = def.region === 'underHeader';
  const withRail = !under && dock.rail;
  const bubbleWidth = withRail ? Math.min(BUBBLE_MAX, 380, width - RAIL - SIDE * 2) : Math.min(BUBBLE_MAX, width - SIDE * 2);

  let arrow: { side: 'top' | 'bottom'; x?: number } | undefined;
  if (under) {
    // The mode switch spans the header, so its pointer is centred; the surah name's own ring says the rest.
    if (hint === 'reader.mode') arrow = { side: 'top' };
  } else if (!dock.rail && def.anchor) {
    const rtl = I18nManager.isRTL;
    let at: number | null;
    if (def.anchor === 'mic' && !dock.slots.includes('mic')) {
      at = dock.micShown ? (rtl ? MIC_FROM_END : dock.barWidth - MIC_FROM_END) : null;
    } else {
      const slot = dockSlotCenter(def.anchor, dock.slots, dock.barWidth);
      // The slots run the other way round in a right-to-left layout.
      at = slot === null ? null : rtl ? dock.barWidth - slot : slot;
    }
    if (at !== null) {
      // The bubble and the bar share a centre, so the point sits this far from the bubble's left edge.
      const fromBubbleLeft = bubbleWidth / 2 + (at - dock.barWidth / 2);
      arrow = { side: 'bottom', x: Math.min(bubbleWidth - ARROW_EDGE, Math.max(ARROW_EDGE, fromBubbleLeft)) };
    }
  }

  const place = under
    ? { top: headerBottom + UNDER_GAP, left: 0, right: 0, alignItems: 'center' as const }
    : withRail
      ? { bottom: dock.bottom + GAP, right: RAIL + GAP, alignItems: 'flex-end' as const }
      : { bottom: dock.bottom + GAP, left: 0, right: 0, alignItems: 'center' as const };

  return (
    <View pointerEvents="box-none" testID="reader-hints" style={[styles.wrap, place]}>
      <HintBubble
        key={hint}
        id={hint}
        title={text.title}
        body={text.body}
        phase={phase}
        progress={progress}
        arrow={arrow}
        motif={hint === 'reader.ayah' ? 'tap' : undefined}
        onNotNow={notNow}
        onStopAll={stopAll}
        style={{ width: bubbleWidth }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', zIndex: 6 },
});
