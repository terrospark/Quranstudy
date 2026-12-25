import { Component, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { localDay } from '../../state/adhkar';
import { BOOK_TITLE, bookTitleLine } from './bookFace';
import { KIND_GLYPH } from './glyphs';
import { Flap, LacquerGround, Rosette, lacquerShadow, useLacquer } from './Lacquer';
import { PortalGlyph } from './ornament';
import { useAdhkarCard, useAdhkarCardAt, type AdhkarCardState } from './useAdhkarCard';

const STAR = 30;
const SQUARE = 20;

/**
 * The rub al-hizb's eight-point star as a printed book sets it beside a heading: two hairline squares,
 * one turned a quarter, and a small lozenge at the centre. Drawn from views, so it is no new asset.
 */
export function EightPointStar({ size = STAR }: { size?: number }) {
  const j = useJariya();
  const side = Math.round((size * SQUARE) / STAR);
  const dot = Math.max(3, Math.round(size / 7));
  const square = { width: side, height: side, borderColor: j.accent };
  return (
    <View testID="adhkar-star" accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.star, { width: size, height: size }]}>
      <View style={[styles.square, square]} />
      <View style={[styles.square, square, styles.turned]} />
      <View style={[styles.turned, { width: dot, height: dot, backgroundColor: j.accent }]} />
    </View>
  );
}

const STAR_PATH = 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.8L12 3.5z';

/** The favourite star, filled: the outline `star` icon's shape, in the colour given. */
export function FilledStar({ color, size: side }: { color: string; size: number }) {
  return (
    <Svg width={side} height={side} viewBox="0 0 24 24" accessible={false}>
      <Path d={STAR_PATH} fill={color} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  );
}

/**
 * The book's Arabic name in its sharp Kufi, in gold. Never cut short: the line is tall enough for every
 * stroke, so iOS clips nothing.
 */
export function HisnTitleAr({ text, size = 22, color, maxScale = MAX_FONT_SCALE }: { text: string; size?: number; color?: string; maxScale?: number }) {
  const j = useJariya();
  return (
    <Text
      testID="adhkar-title-ar"
      accessibilityLanguage="ar"
      maxFontSizeMultiplier={maxScale}
      style={{
        fontFamily: BOOK_TITLE,
        fontSize: size,
        lineHeight: bookTitleLine(size),
        color: color ?? j.goldText,
        writingDirection: 'rtl',
      }}
    >
      {text}
    </Text>
  );
}

/** The card's whole width where the page has the side margins; without it the card brings its own. */
type CardWidth = { width?: number };

/**
 * Ḥiṣn al-Muslim on Today, drawn as the small lacquered book it is: a medallion whose petals turn
 * gold as the moment's adhkar are said, the book's name, the part this moment suggests and how much of
 * it is done, and the binding's gold flap. A tap opens that part; the flap (or a long press) opens the
 * whole book. A finished part says so, with a check, and no more.
 */
export function AdhkarCard({ width }: CardWidth) {
  return (
    <PrayerGuard key={localDay(new Date())} fallback={<BookRow width={width} />}>
      <LiveRow width={width} />
    </PrayerGuard>
  );
}

/**
 * The card never goes because the prayer data does: if reading it throws, the card is drawn again
 * without times, and so offers the whole book. Keyed on the local day by its callers, so a new day
 * tries the prayer times again.
 */
export class PrayerGuard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function LiveRow({ width }: CardWidth) {
  return <AdhkarRow card={useAdhkarCard()} width={width} />;
}

function BookRow({ width }: CardWidth) {
  return <AdhkarRow card={useAdhkarCardAt(null, new Date())} width={width} />;
}

const RADIUS = 26;
const MIN_HEIGHT = 84;
const PAD = 20;
const GAP = 11;
const GAP_SMALL = 9;
const LEAD = 3;
const STACKED_PAD = 16;
/** Larger text than this puts the medallion above the words instead of beside them. */
const STACK_AT = 1.4;
/**
 * The Arabic title's width for each point of its size: 5.01 in the face itself, up to 5.15 as drawn at
 * these sizes, where letter widths may be rounded to whole pixels. A little over that, so it never wraps.
 */
const TITLE_EMS = 5.2;

/** The Arabic title's size, and how far large text may grow it, so that it always keeps to one line in `room`. */
export function titleFit(room: number, size: number): { size: number; maxScale: number } {
  const fits = (room - 2) / TITLE_EMS;
  const base = Math.min(size, Math.floor(fits));
  return { size: base, maxScale: Math.min(MAX_FONT_SCALE, Math.max(1, fits / base)) };
}

function AdhkarRow({ card, width: column }: { card: AdhkarCardState } & CardWidth) {
  const l = useLacquer();
  const { width, fontScale } = useWindowDimensions();
  const [height, setHeight] = useState(MIN_HEIGHT);
  const small = width < 340;
  const flap = small ? 56 : 64;
  const part = card.beads !== null && !card.done;
  const stacked = fontScale > STACK_AT;
  const seal = small ? 48 : 56;
  const inner = (column ?? width - 2 * PAD) - flap;
  const title = titleFit(stacked ? inner - 2 * STACKED_PAD : inner - LEAD - seal - 2 * (small ? GAP_SMALL : GAP), small ? 19 : 20);
  const medallion = (
    <Rosette
      size={seal}
      total={card.beads?.total ?? 0}
      done={card.beads?.done ?? 0}
      glyph={card.done ? 'check' : KIND_GLYPH[card.kind]}
      rtl={card.rtl}
      l={l}
    />
  );
  return (
    <View style={column === undefined ? styles.pad : { width: column }}>
      <View testID="adhkar-card-row" style={[styles.card, { backgroundColor: l.ground, direction: card.rtl ? 'rtl' : 'ltr' }, lacquerShadow(l)]}>
        <LacquerGround radius={RADIUS} l={l} />
        <Pressable
          testID="adhkar-card"
          accessibilityRole="button"
          accessibilityLabel={card.a11yLabel}
          accessibilityActions={[{ name: 'longpress', label: card.title }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'longpress') card.openBook();
          }}
          onPress={card.open}
          onLongPress={card.holdBook}
          style={({ pressed }) => [styles.main, small && styles.mainSmall, stacked && styles.stacked, pressed && styles.pressed]}
        >
          {stacked ? null : <View style={styles.lead} />}
          {card.done ? <View testID="adhkar-card-done">{medallion}</View> : medallion}
          <View style={stacked ? styles.textsStacked : styles.texts}>
            {/* The count shares the title's line, and drops below it only when large text leaves no room. */}
            <View style={styles.top}>
              <HisnTitleAr text={card.titleAr} size={title.size} maxScale={title.maxScale} color={l.metal} />
              {part && card.beads ? (
                <Text testID="adhkar-card-count" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.count, { color: l.metal }]}>
                  {copy.adhkar.progress(card.beads.done, card.beads.total)}
                </Text>
              ) : null}
            </View>
            {card.ar ? null : (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: l.soft }]}>
                {card.title}
              </Text>
            )}
            <Text testID="adhkar-card-name" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, small && styles.nameSmall, { color: l.paper }]}>
              {part ? card.name : card.line}
            </Text>
          </View>
        </Pressable>
        {/* Beside the row, not inside it: two buttons a screen reader can reach one after the other. */}
        <Pressable
          testID="adhkar-portal"
          accessibilityRole="button"
          accessibilityLabel={copy.adhkar.openChapters}
          onPress={card.openChapters}
          onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))}
          style={({ pressed }) => [styles.portal, { width: flap }, pressed && styles.pressed]}
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Flap width={flap} height={height} rtl={card.rtl} l={l} />
          </View>
          {/* Past the flap's point, on its broad side. */}
          <View style={{ width: Math.round(flap * 0.34) }} />
          <View style={styles.portalGlyph}>
            <PortalGlyph color={l.onFlap} size={small ? 21 : 23} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: PAD },
  pressed: { opacity: 0.78 },
  card: { minHeight: MIN_HEIGHT, borderRadius: RADIUS, flexDirection: 'row', alignItems: 'stretch' },
  main: { flex: 1, minWidth: 0, paddingVertical: 9, gap: GAP, flexDirection: 'row', alignItems: 'center' },
  mainSmall: { gap: GAP_SMALL },
  // With the row's gap, the space before the medallion. A box, not a padding, so it is on the right side in Arabic on web too.
  lead: { width: LEAD },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 6, paddingHorizontal: STACKED_PAD },
  star: { alignItems: 'center', justifyContent: 'center' },
  square: { position: 'absolute', borderWidth: 1.25 },
  turned: { transform: [{ rotate: '45deg' }] },
  texts: { flex: 1, minWidth: 0 },
  textsStacked: { alignSelf: 'stretch' },
  // The Kufi's line is tall for its strokes; pull the words back up under it.
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, marginTop: -4 },
  title: { fontFamily: typeTokens.ui, fontSize: 12, lineHeight: 16, marginTop: -3 },
  name: { fontFamily: typeTokens.display, fontSize: 15.5, lineHeight: 20, marginTop: 3 },
  nameSmall: { fontSize: 14.5, lineHeight: 19 },
  count: { fontFamily: typeTokens.uiSemiBold, fontSize: 12.5, lineHeight: 17 },
  // Rounded all round: nothing is drawn in the inner corners, so this holds whichever side the flap is on.
  portal: { minHeight: MIN_HEIGHT, flexDirection: 'row', alignItems: 'center', borderRadius: RADIUS, overflow: 'hidden' },
  portalGlyph: { flex: 1, alignItems: 'center' },
});
