import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { create } from 'zustand';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { useA11y } from '../../ui/a11y';
import { useContentDimensions } from '../../ui/primitives/contentWidth';
import { readerSwiftUI } from '../../ui/swift/readerLook';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { hintDid } from '../hints/store';
import { useHintOn } from '../hints/useHint';
import { HintPulse } from '../hints/HintPulse';
import { chromePalette } from './freeroam/chromePalette';
import { useMushafStyle } from './mushafStyles';
import { readerSurface, useReaderSettings, type MushafMotion, type ReaderLayout } from './readerSettings';

/** Least room the switch takes under the reader's header: a 44 pt cell inside its track. */
export const MODE_SWITCH_HEIGHT = 52;

/** An ayah a reader is at. */
export interface ReadingPlace {
  chapter: number;
  verse: number;
}

interface ReadingModeState {
  /** Room the switch really takes: more than the least when large text or a long label wraps. */
  height: number;
  /** The ayah that was on screen when the mode was last changed; the new mode opens there. */
  carried: ReadingPlace | null;
}

/** Not saved: it lives for one visit to the reader. */
export const useReadingMode = create<ReadingModeState>(() => ({ height: MODE_SWITCH_HEIGHT, carried: null }));

/** A window lower than this is a phone on its side: Study's strip is put away and the reader's bar is one row. */
export const LOW_WINDOW = 500;
/** The narrowest window whose one row still holds the switch beside the surah name. */
const ONE_ROW_MIN_WIDTH = 640;

/** Whether the switch sits in the header's own row. The scrolling Mushaf has a header of its own. */
export function useCompactHeader(): boolean {
  const { width, height } = useContentDimensions();
  const surface = useReaderSettings(readerSurface);
  return !readerSwiftUI() && surface !== 'scroll' && height < LOW_WINDOW && width >= ONE_ROW_MIN_WIDTH;
}

/** The room to leave under the header for the switch: none when it sits in the header's row. */
export function useModeSwitchHeight(): number {
  const height = useReadingMode((s) => s.height);
  return useCompactHeader() ? 0 : height;
}

let placeSource: (() => ReadingPlace | null) | null = null;

/** The mode on screen says how to find the ayah in view; null when it leaves. */
export function setReadingPlaceSource(source: (() => ReadingPlace | null) | null) {
  placeSource = source;
}

/** Change how the Quran is read, remembering the ayah in view so the new mode opens on it. */
export function changeReadingMode(next: ReaderLayout) {
  // Choosing the mode already open must not drop the place an earlier switch carried.
  if (next === useReaderSettings.getState().layout) return;
  // Before the change, so a hint on screen is still on screen when it is marked done and shows its tick.
  hintDid('reader.mode');
  useReadingMode.setState({ carried: placeSource?.() ?? null });
  useReaderSettings.getState().setLayout(next);
}

/**
 * Change how the Mushaf moves, pages or scroll, remembering the ayah in view so the other
 * movement opens on it. Also records that the choice was made.
 */
export function changeMushafMotion(next: MushafMotion) {
  const settings = useReaderSettings.getState();
  // Confirming the movement already in use must not drop the place an earlier switch carried.
  if (next !== settings.mushafMotion) useReadingMode.setState({ carried: placeSource?.() ?? null });
  settings.setMushafMotion(next);
}

export function clearCarriedPlace() {
  useReadingMode.setState({ carried: null });
}

/**
 * Where a mode opens: the ayah carried from the mode before when it is in this surah, else what
 * the route asked for. A carried ayah leaves the page to be worked out from it.
 */
export function startingPlace(
  carried: ReadingPlace | null,
  chapter: number,
  initialVerse: number | undefined,
  initialPage: number | undefined,
): { verse: number | undefined; page: number | undefined } {
  if (carried && carried.chapter === chapter) return { verse: carried.verse, page: undefined };
  return { verse: initialVerse, page: initialPage };
}

/** The two ways to read, in the order they are shown. */
export const readingModes = (): { value: ReaderLayout; label: string }[] => [
  { value: 'mushaf', label: copy.readerLayoutMushaf },
  { value: 'wordByWord', label: copy.readerModeStudy },
];

/** The colours of the switch, taken from the bar it sits on so it reads as part of that bar. */
export interface ModeSwitchTone {
  track: string;
  border: string;
  thumb: string;
  ink: string;
  inkSelected: string;
  /** Which system scheme the native control draws in. */
  scheme: 'light' | 'dark';
  /** The native control's accent. */
  seed: string;
}

/**
 * Every surface takes the app's look from Customise: Study and the paged Mushaf the app's bar, the scrolling Mushaf
; * glass stained in the app's button colour. One switch on three surfaces, so changing mode never leaves a control
 * from the screen before.
 */
export function useModeSwitchTone(): ModeSwitchTone {
  const j = useJariya();
  const surface = useReaderSettings(readerSurface);
  if (surface === 'scroll') {
    const p = chromePalette(j);
    return { track: p.strip, border: p.active, thumb: p.active, ink: p.ink, inkSelected: p.ink, scheme: p.scheme, seed: p.ink };
  }
  return { track: j.surface, border: j.outline, thumb: j.card, ink: j.muted, inkSelected: j.ink, scheme: j.dark ? 'dark' : 'light', seed: j.accent };
}

const PAD = 3;
/** The switch's width in the header's row, before large text. */
const IN_ROW_WIDTH = 200;
/** In the row the segments keep 44 pt to touch, and the track drawn behind them is this much smaller at the top and bottom. */
const IN_ROW_INSET = 4;
const GAP = 3;

const measured = (event: LayoutChangeEvent) => {
  const height = Math.max(MODE_SWITCH_HEIGHT, Math.ceil(event.nativeEvent.layout.height));
  if (height !== useReadingMode.getState().height) useReadingMode.setState({ height });
};

interface Props {
  /** The scrolling Mushaf floats the switch in its own row of the header, with no outer padding of its own. */
  bare?: boolean;
  /** In the header's own row: one 44 pt line, a fixed width, and no room of its own to report. */
  inRow?: boolean;
}

/** Mushaf or Study: one touch changes how the same place in the Quran is read. */
export function ReadingModeSwitch({ bare, inRow }: Props = {}) {
  const { width, fontScale } = useContentDimensions();
  const layout = useReaderSettings((s) => s.layout);
  const tone = useModeSwitchTone();
  const hinted = useHintOn('reader.mode');
  const { reduceMotion } = useA11y();
  const modes = readingModes();
  const index = Math.max(0, modes.findIndex((m) => m.value === layout));
  const [trackWidth, setTrackWidth] = useState(0);
  const cell = trackWidth > 0 ? (trackWidth - 2 * PAD - (modes.length - 1) * GAP) / modes.length : 0;

  // The thumb slides to the chosen mode, so the change answers the touch that made it.
  const x = useSharedValue(index);
  useEffect(() => {
    x.value = reduceMotion ? index : withTiming(index, { duration: 240, easing: Easing.out(Easing.cubic) });
  }, [index, reduceMotion, x]);
  const step = cell + GAP;
  const thumbMotion = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * step }] }), [step]);

  return (
    <View
      testID="reading-mode-switch"
      onLayout={inRow ? undefined : measured}
      style={inRow ? [styles.bare, { width: Math.min(IN_ROW_WIDTH * Math.max(1, fontScale), width * 0.36) }] : bare ? styles.bare : styles.wrap}
    >
      <HintPulse on={hinted} radius={22} inside color={tone.seed}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={copy.readingMode}
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
        style={[styles.track, inRow ? styles.trackInRow : { backgroundColor: tone.track, borderColor: tone.border }]}
      >
        {inRow && <View pointerEvents="none" style={[styles.trackDrawn, { backgroundColor: tone.track, borderColor: tone.border }]} />}
        {cell > 0 && (
          <Animated.View
            pointerEvents="none"
            testID="reading-mode-thumb"
            style={[styles.thumb, inRow && styles.thumbInRow, { width: cell, backgroundColor: tone.thumb }, thumbMotion]}
          />
        )}
        {modes.map((m) => {
          const selected = m.value === layout;
          return (
            <Pressable
              key={m.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                if (selected) return;
                void haptics.select();
                changeReadingMode(m.value);
              }}
              style={styles.segment}
            >
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                {...(inRow ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 } : null)}
                style={[styles.text, selected && styles.textSelected, { color: selected ? tone.inkSelected : tone.ink }]}
              >
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      </HintPulse>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: MODE_SWITCH_HEIGHT, paddingHorizontal: 12, paddingBottom: 4, justifyContent: 'center' },
  bare: { justifyContent: 'center' },
  track: { flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, padding: PAD, gap: GAP },
  trackInRow: { borderWidth: 0, paddingVertical: 0 },
  trackDrawn: { position: 'absolute', top: IN_ROW_INSET, bottom: IN_ROW_INSET, left: 0, right: 0, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999 },
  thumb: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  thumbInRow: { top: IN_ROW_INSET + PAD, bottom: IN_ROW_INSET + PAD },
  segment: { flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  text: { fontFamily: 'Inter-Medium', fontSize: 14, textAlign: 'center' },
  textSelected: { fontFamily: 'Inter-SemiBold' },
});
