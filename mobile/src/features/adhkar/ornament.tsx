import { memo, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';

/**
 * The ornament Ḥiṣn al-Muslim is dressed in: one pointed arch (a doorway into the fortress the
 * book is named for) and the eight-point star at its peak, drawn as paths so nothing is a new asset.
 * Everything here is decoration or a plain button: no Quran text, no strings of its own.
 */

const f = (n: number) => Number(n.toFixed(2));

/**
 * A pointed arch, open at the foot: up the left wall to the springing line, two curves meeting at
 * the apex, down the right wall. `spring` is how far down the box the walls stop and the curve
 * begins (0.5: half way); `inset` pulls the whole arch in from the box on every side.
 */
export function archPath(w: number, h: number, inset = 0, spring = 0.5): string {
  const x0 = inset;
  const x1 = w - inset;
  const top = inset;
  const bottom = h - inset;
  const cx = w / 2;
  const s = top + (bottom - top) * spring;
  const rise = s - top;
  const half = cx - x0;
  return (
    `M${f(x0)} ${f(bottom)} V${f(s)} ` +
    `C${f(x0)} ${f(s - rise * 0.62)} ${f(cx - half * 0.42)} ${f(top + rise * 0.2)} ${f(cx)} ${f(top)} ` +
    `C${f(cx + half * 0.42)} ${f(top + rise * 0.2)} ${f(x1)} ${f(s - rise * 0.62)} ${f(x1)} ${f(s)} V${f(bottom)}`
  );
}

/**
 * The head of the same arch on its own, for a tile whose walls are drawn by the box beneath it:
 * from the foot of the box at the left, over the apex, to the foot at the right.
 */
export function archCap(w: number, h: number, inset = 0): string {
  const x0 = inset;
  const x1 = w - inset;
  const cx = w / 2;
  const rise = h - inset;
  const half = cx - x0;
  return (
    `M${f(x0)} ${f(h)} ` +
    `C${f(x0)} ${f(h - rise * 0.62)} ${f(cx - half * 0.42)} ${f(inset + rise * 0.2)} ${f(cx)} ${f(inset)} ` +
    `C${f(cx + half * 0.42)} ${f(inset + rise * 0.2)} ${f(x1)} ${f(h - rise * 0.62)} ${f(x1)} ${f(h)}`
  );
}

/** The eight-point star of two overlapping squares, as one 16-point outline around (cx, cy). */
export function starPath(cx: number, cy: number, outer: number): string {
  const inner = outer * (Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8));
  const pts: string[] = [];
  for (let k = 0; k < 16; k++) {
    const r = k % 2 === 0 ? outer : inner;
    const a = (k * Math.PI) / 8 - Math.PI / 2;
    pts.push(`${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`);
  }
  return `M${pts.join(' L')} Z`;
}

const GLYPH_ARCH = archPath(13, 17.5, 0, 0.52);
const GLYPH_STAR = starPath(12, 14, 2.7);

/** The portal: a doorway with the star inside it. Decorative; the button around it carries the label. */
export function PortalGlyph({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false} importantForAccessibility="no-hide-descendants">
      <G transform="translate(5.5 3)">
        <Path d={GLYPH_ARCH} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      </G>
      <Path d="M3.75 20.5 H20.25" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Path d={GLYPH_STAR} fill={color} />
    </Svg>
  );
}

const PORTAL = 44;
const PRESSED_SCALE = 0.86;

/**
 * The small round door to the book's chapters. It gives under the finger and springs back as it
 * opens; with Reduce Motion it does not move. The caller's `onPress` does the opening.
 */
export function PortalButton({ label, onPress, testID = 'adhkar-portal' }: { label: string; onPress: () => void; testID?: string }) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const [scale] = useState(() => new Animated.Value(1));
  const to = (toValue: number) => {
    if (reduceMotion) return;
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 36, bounciness: toValue === 1 ? 12 : 0 }).start();
  };
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={() => to(PRESSED_SCALE)}
      onPressOut={() => to(1)}
      style={styles.portalHit}
    >
      <Animated.View style={[styles.portal, { backgroundColor: j.goldFaint, borderColor: j.cardBorder, transform: [{ scale }] }]}>
        <PortalGlyph color={j.goldText} />
      </Animated.View>
    </Pressable>
  );
}

/** Room above the arch for the star that sits on its apex. */
const FRAME_TOP = 12;
const FRAME_INSET = 8;
const FRAME_SPRING = 0.56;

/**
 * The book's title page: a double-lined arch on a threshold line, the star at its peak, and the
 * title (the children) standing in the doorway.
 */
export function ArchFrame({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const j = useJariya();
  const apex = FRAME_TOP + FRAME_INSET;
  return (
    <View style={{ width, height: height + FRAME_TOP }}>
      <Svg width={width} height={height + FRAME_TOP} accessible={false} importantForAccessibility="no-hide-descendants">
        <G transform={`translate(0 ${FRAME_TOP})`}>
          <Path d={archPath(width, height, FRAME_INSET, FRAME_SPRING)} fill={j.card} stroke={j.gold} strokeOpacity={0.7} strokeWidth={1.25} />
          <Path d={archPath(width, height, FRAME_INSET + 7, FRAME_SPRING)} fill="none" stroke={j.gold} strokeOpacity={0.35} strokeWidth={1} />
          <Path d={`M0 ${f(height - FRAME_INSET)} H${f(width)}`} stroke={j.gold} strokeOpacity={0.7} strokeWidth={1.25} />
        </G>
        <Path d={starPath(width / 2, apex, 9)} fill={j.bg} stroke={j.gold} strokeWidth={1.25} strokeLinejoin="round" />
      </Svg>
      <View
        style={[
          styles.frameInside,
          { top: FRAME_TOP + height * 0.34, bottom: FRAME_INSET + 4, left: FRAME_INSET + 14, right: FRAME_INSET + 14 },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

/** The star a chapter's number sits in, as an ayah's number sits in its marker; filled once the chapter is done today. */
export const StarMedallion = memo(function StarMedallion({ size, done }: { size: number; done: boolean }) {
  const j = useJariya();
  return (
    <Svg
      testID={done ? 'adhkar-medallion-done' : 'adhkar-medallion'}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      style={styles.behind}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d={MEDALLION}
        fill={done ? j.goldFaint : 'none'}
        stroke={j.gold}
        strokeOpacity={done ? 1 : 0.55}
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
    </Svg>
  );
});

const MEDALLION = starPath(20, 20, 19);

/** No string carries more beads than this; a longer part fills its beads in proportion. */
export const MAX_STRING = 24;

/**
 * How `done` of `total` adhkar read as a string of beads: one bead each up to `MAX_STRING`, then
 * in proportion, never showing a started part as empty nor an unfinished one as full.
 */
export function beadString(total: number, done: number): { beads: number; filled: number } {
  const n = Math.max(0, Math.floor(total));
  const d = Math.min(Math.max(0, Math.floor(done)), n);
  if (n <= MAX_STRING) return { beads: n, filled: d };
  if (d === n) return { beads: MAX_STRING, filled: MAX_STRING };
  return { beads: MAX_STRING, filled: d === 0 ? 0 : Math.max(1, Math.floor((d * MAX_STRING) / n)) };
}

const BEAD = 6;

/**
 * A thread of small gold beads that fill from the leading edge as adhkar are finished. Decoration
 * only: the line of text beside it already says "4 of 26". A filled bead is state, so it is drawn in
 * the text-grade gold (`goldText`), which holds its contrast on the card; the ornaments keep `gold`.
 */
export const BeadString = memo(function BeadString({ total, done, testID = 'adhkar-beads' }: { total: number; done: number; testID?: string }) {
  const j = useJariya();
  const { beads, filled } = beadString(total, done);
  if (beads === 0) return null;
  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.string, beads === 1 && styles.stringOne]}
    >
      <View style={[styles.thread, { backgroundColor: j.ringTrack }]} />
      {Array.from({ length: beads }, (_, i) => (
        <View
          key={i}
          testID={i < filled ? 'adhkar-bead-on' : 'adhkar-bead'}
          style={[styles.bead, i < filled ? { backgroundColor: j.goldText, borderColor: j.goldText } : { backgroundColor: j.card, borderColor: j.outline }]}
        />
      ))}
    </View>
  );
});

/**
 * Which adhkar each bead of a chapter's string stands for: one each up to `MAX_STRING`, then even
 * runs of them, so a long chapter still fits one line.
 */
export function beadOf(index: number, total: number): number {
  if (total <= MAX_STRING) return index;
  return Math.min(MAX_STRING - 1, Math.floor((index * MAX_STRING) / total));
}

const DOT = 6;
const DOT_NOW = 10;

/**
 * Where the Learner is in a chapter: a bead a dhikr (or a run of them in a long chapter), gold once
 * done, the one being read ringed. Decoration: the header already reads "3 of 26".
 */
export const PageBeads = memo(function PageBeads({ done, index }: { done: readonly boolean[]; index: number }) {
  const j = useJariya();
  const total = done.length;
  if (total < 2) return null;
  const beads = Math.min(total, MAX_STRING);
  const full = Array.from({ length: beads }, () => true);
  for (let i = 0; i < total; i++) if (!done[i]) full[beadOf(i, total)] = false;
  const now = beadOf(Math.min(Math.max(index, 0), total - 1), total);
  return (
    <View testID="adhkar-page-beads" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.pageBeads}>
      <View style={[styles.thread, { backgroundColor: j.ringTrack }]} />
      {full.map((on, i) => (
        <View key={i} style={styles.dotSlot}>
          <View
            testID={i === now ? 'adhkar-page-bead-now' : on ? 'adhkar-page-bead-on' : 'adhkar-page-bead'}
            style={[
              i === now ? styles.dotNow : styles.dot,
              on ? { backgroundColor: j.goldText, borderColor: j.goldText } : { backgroundColor: j.bg, borderColor: i === now ? j.goldText : j.outline },
            ]}
          />
        </View>
      ))}
    </View>
  );
});

const CREST_W = 84;
const CREST_H = 22.5;
const CREST_BUMP = 'M0 27.5 C26 27.5 42 17 56 1 C70 17 86 27.5 112 27.5';
const CREST_STAR = starPath(56, 20.5, 5.5);
/** The crest's line as fine as the leaf's own border it joins (in the drawing's units, which are 4/3 of a point). */
const CREST_LINE = (Math.max(StyleSheet.hairlineWidth, 0.5) * 112) / CREST_W;
/** How far the crest stands above the page it crowns; the scroll content leaves this much room. */
export const CREST_RISE = Math.ceil((CREST_H * 27.5) / 30);

/**
 * The page's crest: its top edge rises to a point at the middle, a small star under the peak.
 * Laid over the leaf's own top border, which it hides beneath the rise.
 */
export const LeafCrest = memo(function LeafCrest() {
  const j = useJariya();
  return (
    <Svg
      testID="dhikr-crest"
      width={CREST_W}
      height={CREST_H}
      viewBox="0 0 112 30"
      style={styles.crest}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={`${CREST_BUMP} V30 H0 Z`} fill={j.card} />
      <Path d={CREST_BUMP} fill="none" stroke={j.cardBorder} strokeWidth={CREST_LINE} />
      <Path d={CREST_STAR} fill="none" stroke={j.gold} strokeWidth={1.2} strokeLinejoin="round" />
    </Svg>
  );
});

/** Four fine gold corners, as a bookbinder tools a page; they sit in the page's margin, under nothing. */
export const LeafCorners = memo(function LeafCorners() {
  const j = useJariya();
  const c = { borderColor: j.gold };
  return (
    <View testID="dhikr-corners" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <View style={[styles.corner, styles.cornerTL, c]} />
      <View style={[styles.corner, styles.cornerTR, c]} />
      <View style={[styles.corner, styles.cornerBL, c]} />
      <View style={[styles.corner, styles.cornerBR, c]} />
    </View>
  );
});

const CORNER = 10;
const CORNER_INSET = 10;

const styles = StyleSheet.create({
  portalHit: { width: PORTAL, height: PORTAL, alignItems: 'center', justifyContent: 'center' },
  portal: { width: 38, height: 38, borderRadius: 19, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  frameInside: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  behind: { position: 'absolute', top: 0, left: 0 },
  // Beads and thread keep to physical left and right; the row itself follows the interface's direction.
  string: { height: BEAD, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stringOne: { justifyContent: 'center' },
  thread: { position: 'absolute', left: 0, right: 0, top: '50%', height: StyleSheet.hairlineWidth },
  bead: { width: BEAD, height: BEAD, borderRadius: BEAD / 2, borderWidth: 1 },
  pageBeads: { height: DOT_NOW, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dotSlot: { width: DOT_NOW, height: DOT_NOW, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 1 },
  dotNow: { width: DOT_NOW, height: DOT_NOW, borderRadius: DOT_NOW / 2, borderWidth: 1.5 },
  crest: { position: 'absolute', top: -CREST_RISE, left: '50%', marginLeft: -CREST_W / 2 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, opacity: 0.6 },
  cornerTL: { top: CORNER_INSET, left: CORNER_INSET, borderTopWidth: 1, borderLeftWidth: 1 },
  cornerTR: { top: CORNER_INSET, right: CORNER_INSET, borderTopWidth: 1, borderRightWidth: 1 },
  cornerBL: { bottom: CORNER_INSET, left: CORNER_INSET, borderBottomWidth: 1, borderLeftWidth: 1 },
  cornerBR: { bottom: CORNER_INSET, right: CORNER_INSET, borderBottomWidth: 1, borderRightWidth: 1 },
});
