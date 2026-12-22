import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, type ComponentRef, type PropsWithChildren } from 'react';
import { Platform, ScrollView, StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { usePlayer } from '../../audio/player';
import { useA11y } from '../../ui/a11y';
import { useAyahSelection } from './ayahSelection';
import type { FollowPause } from './followPause';
import { MUSHAF_SIDEWAYS_INK_ROOM, type MushafPageFit } from './mushafLayout';
import type { MushafLineItem } from './MushafLines';
import { SIDEWAYS_FIRST_LINE, lineOfAyah, lineSpans, openingLine, recitedLine, type LineSpan } from './mushafPlace';
import { useFollowsRecitation } from './useFollowsRecitation';

/** What a printed page scrolls in on a phone held sideways. */
export interface SidewaysArea {
  /** Height of the glass; the page runs under the controls, which float over it. */
  height: number;
  /** Room kept above the page for the header, and below it for the dock. */
  headerRoom: number;
  dockRoom: number;
  /** The safe edges the page runs between once the controls are put away. */
  safeTop: number;
  safeBottom: number;
  chromeHidden: boolean;
  /** The ayah the reader was opened at: a page that holds it opens there. */
  opening: string | null;
  /** Shared with the page turns: a drag by hand stops the page following the recitation for a while. */
  pause: FollowPause;
}

const SidewaysAreaContext = createContext<SidewaysArea | null>(null);
export const SidewaysAreaProvider = SidewaysAreaContext.Provider;

interface PageMover {
  /** Shows the page's opening line: at its rest when the line is in view there, else with the line at the top. */
  open: (line: LineSpan | null, area: SidewaysArea) => void;
  /** Brings lines into view, moving only when none of them is. `lines[0]` goes to the top. */
  reveal: (lines: readonly LineSpan[], area: SidewaysArea) => void;
  /** The page is where the app put it: the Learner has not moved it since. */
  untouched: () => boolean;
}
const PageMoverContext = createContext<PageMover | null>(null);

/** Where the top of the page rests: under the header, or at the safe top once the header is away. */
export function pageRest(area: Pick<SidewaysArea, 'chromeHidden' | 'headerRoom' | 'safeTop'>): number {
  return area.chromeHidden ? Math.max(0, area.headerRoom - area.safeTop) : 0;
}

/**
 * The highest a line is read from: clear of the header, or with the controls away clear of the small
 * surah capsule, which floats at the safe top as deep as the page's own head.
 */
function bandTop(area: SidewaysArea): number {
  return area.chromeHidden ? area.safeTop + SIDEWAYS_FIRST_LINE : area.headerRoom + MUSHAF_SIDEWAYS_INK_ROOM;
}

/**
 * The scroll view every printed page sits in. It is always there, so turning the phone never
 * remounts the page, but it only scrolls when there is a `SidewaysArea`: upright, and on a tablet,
 * its content is exactly the page's own box and it takes no touches.
 *
 * It reads the area from context, not props, so showing or hiding the controls moves the page
 * without drawing its words again.
 */
export function MushafPageScroller({ testID, contentStyle, children }: PropsWithChildren<{ testID: string; contentStyle: StyleProp<ViewStyle> }>) {
  const area = useContext(SidewaysAreaContext);
  const { reduceMotion } = useA11y();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const y = useRef(0);
  // Where the app last put the page. Asked for again when the content changes height (the words
  // arriving after the skeleton), and forgotten once the Learner moves the page.
  const wanted = useRef<number | null>(null);
  const restedAt = useRef<number | null>(null);

  const contentHeight = useRef<number | null>(null);
  // The Learner's finger, or the fling it left behind, is moving the page.
  const byHand = useRef(false);

  const height = area?.height ?? 0;
  const go = useCallback((animated: boolean) => {
    if (wanted.current === null) return;
    // No further than the foot of the page.
    const end = contentHeight.current === null ? Infinity : Math.max(0, contentHeight.current - height);
    y.current = Math.min(wanted.current, end);
    ref.current?.scrollTo({ x: 0, y: y.current, animated });
  }, [height]);
  const scrollTo = useCallback((to: number, animated: boolean) => {
    wanted.current = to;
    go(animated);
  }, [go]);

  const rest = area ? pageRest(area) : null;
  useLayoutEffect(() => {
    const before = restedAt.current;
    restedAt.current = rest;
    if (rest === null) {
      // Upright again: the page fills the glass from its top.
      if (before !== null) scrollTo(0, false);
      wanted.current = null;
      return;
    }
    if (before === null) {
      contentHeight.current = null;
      // Lines that are already here ran first and have said where to open.
      wanted.current ??= rest;
      go(false);
    }
    // The controls came or went: a page still at its top stays at its top; further down it stays put.
    else if (before !== rest && y.current <= Math.max(before, rest) + 1) scrollTo(rest, !reduceMotion);
  }, [go, rest, reduceMotion, scrollTo]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    y.current = event.nativeEvent.contentOffset.y;
  }, []);
  const pause = area?.pause;
  const noteDrag = useCallback(() => {
    wanted.current = null;
    pause?.note();
  }, [pause]);
  const onDragStart = useCallback(() => {
    byHand.current = true;
    noteDrag();
  }, [noteDrag]);
  // A scroll by the app ends in a momentum event too on iOS; only the Learner's own fling counts.
  const onMomentumEnd = useCallback(() => {
    if (byHand.current) noteDrag();
    byHand.current = false;
  }, [noteDrag]);
  const onContentSizeChange = useCallback((_: number, h: number) => {
    contentHeight.current = h;
    go(false);
  }, [go]);

  const mover = useMemo<PageMover>(() => {
    const bandFoot = (a: SidewaysArea) => a.height - (a.chromeHidden ? a.safeBottom : a.dockRoom);
    /** Where the line starts: at its surah's panel, unless the two together are taller than the glass. */
    const start = (line: LineSpan, a: SidewaysArea) => (line.bottom - line.top > bandFoot(a) - bandTop(a) ? line.text : line.top);
    const inView = (line: LineSpan, at: number, a: SidewaysArea) =>
      a.headerRoom + start(line, a) - at >= bandTop(a) - 1 && a.headerRoom + line.bottom - at <= bandFoot(a) + 1;
    const toTop = (line: LineSpan, a: SidewaysArea) => Math.max(0, a.headerRoom + start(line, a) - bandTop(a));
    return {
      open: (line, a) => {
        const at = pageRest(a);
        wanted.current = line === null || inView(line, at, a) ? at : toTop(line, a);
        // While the page is only now being laid out sideways, the scroll view goes there itself, once it can.
        if (restedAt.current !== null) go(false);
      },
      reveal: (lines, a) => {
        if (!lines[0] || lines.some((line) => inView(line, y.current, a))) return;
        scrollTo(toTop(lines[0], a), !reduceMotion);
      },
      untouched: () => wanted.current !== null,
    };
  }, [go, reduceMotion, scrollTo]);

  const scrolls = area !== null;
  return (
    <ScrollView
      ref={ref}
      testID={testID}
      // On the web a disabled scroll view refuses every touch, sideways swipes between pages
      // included; there it is held still by its style instead.
      scrollEnabled={Platform.OS === 'web' ? true : scrolls}
      style={[styles.fill, Platform.OS === 'web' && !scrolls && styles.still]}
      contentContainerStyle={[!scrolls && styles.fill, contentStyle]}
      // The page keeps clear of the safe areas itself.
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      automaticallyAdjustsScrollIndicatorInsets={false}
      showsVerticalScrollIndicator={scrolls}
      bounces={false}
      overScrollMode="never"
      directionalLockEnabled
      scrollsToTop={false}
      scrollEventThrottle={32}
      onScroll={scrolls ? onScroll : undefined}
      onScrollBeginDrag={scrolls ? onDragStart : undefined}
      onScrollEndDrag={scrolls ? noteDrag : undefined}
      onMomentumScrollEnd={scrolls ? onMomentumEnd : undefined}
      onContentSizeChange={scrolls ? onContentSizeChange : undefined}
    >
      <PageMoverContext.Provider value={mover}>{children}</PageMoverContext.Provider>
    </ScrollView>
  );
}

/**
 * Keeps the right line of a sideways page in view. Mounted with the page's lines, and drawn as
 * nothing: a recited line that changes re-renders this and none of the words.
 */
export function MushafPagePlace({ lines, fit }: { lines: readonly MushafLineItem[]; fit: MushafPageFit | null }) {
  const area = useContext(SidewaysAreaContext);
  const mover = useContext(PageMoverContext);
  const follows = useFollowsRecitation();
  const opening = area?.opening ?? null;
  const reciting = usePlayer((s) => recitedLine(lines, s, follows));
  const selected = useAyahSelection((s) => s.verseKey);
  const lineBox = fit?.lineBox;
  const headerBox = fit?.headerBox;
  const leading = fit?.leading;
  const spans = useMemo(
    () => (lineBox === undefined || headerBox === undefined || leading === undefined ? null : lineSpans(lines, { lineBox, headerBox, leading })),
    [headerBox, leading, lineBox, lines],
  );

  // The page's opening place, and again if its lines change size (its own font arriving) before the
  // Learner has moved it.
  const openedFor = useRef<LineSpan[] | null>(null);
  useLayoutEffect(() => {
    if (!area || !spans || !mover || openedFor.current === spans) return;
    const again = openedFor.current !== null;
    openedFor.current = spans;
    if (again && !mover.untouched()) return;
    const line = openingLine(lines, {
      selected: useAyahSelection.getState().verseKey, recitation: usePlayer.getState(), follows, opening,
    });
    mover.open(spans[line] ?? null, area);
  }, [area, follows, lines, mover, opening, spans]);

  // The line being recited stays in view, unless the Learner has just moved the page: then the next
  // line after the pause brings it back.
  const before = useRef(reciting);
  useLayoutEffect(() => {
    if (before.current === reciting) return;
    before.current = reciting;
    const line = spans?.[reciting];
    if (line && area && !area.pause.paused()) mover?.reveal([line], area);
  }, [area, mover, reciting, spans]);

  // An ayah selected from the ribbon (the one before or after) may be out of view; one that was
  // tapped never is.
  const selectedBefore = useRef(selected);
  useLayoutEffect(() => {
    if (selectedBefore.current === selected) return;
    selectedBefore.current = selected;
    const first = lineOfAyah(lines, selected);
    if (!area || !spans || !selected || first < 0) return;
    mover?.reveal(spans.filter((_, i) => i >= first && lines[i]!.verseKeys.includes(selected)), area);
  }, [area, lines, mover, selected, spans]);
  return null;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  still: { overflow: 'hidden' },
});
