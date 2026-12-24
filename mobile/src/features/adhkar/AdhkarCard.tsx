import { Component, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { localDay } from '../../state/adhkar';
import { RUQAA, RUQAA_SIDE, ruqaaLine } from '../grammar/arabicFace';
import { HisnDial } from './HisnDial';
import { BeadString, PortalButton } from './ornament';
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
 * The book's Arabic name as a calligrapher writes a title: Ruqʿah, in gold. Never cut short: the line
 * is tall enough for every stroke and the sides leave room for the swashes, so iOS clips nothing.
 */
export function HisnTitleAr({ text, size = 22 }: { text: string; size?: number }) {
  const j = useJariya();
  return (
    <Text
      testID="adhkar-title-ar"
      accessibilityLanguage="ar"
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={{
        fontFamily: RUQAA,
        fontSize: size,
        lineHeight: ruqaaLine(size),
        paddingHorizontal: RUQAA_SIDE,
        color: j.goldText,
        writingDirection: 'rtl',
      }}
    >
      {text}
    </Text>
  );
}

/**
 * Ḥiṣn al-Muslim on Today, one quiet row under the portion: the star, the book's name in Arabic and
 * English, the part of the book this moment suggests and how much of it is done, and under them a
 * string of beads that fills as it is read. A tap opens that part; the portal beside it (or a long
 * press) opens the whole book. A finished part says so, with a check, and no more.
 */
export function AdhkarCard() {
  return (
    <PrayerGuard key={localDay(new Date())} fallback={<BookRow />}>
      <LiveRow />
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

function LiveRow() {
  return <AdhkarRow card={useAdhkarCard()} />;
}

function BookRow() {
  return <AdhkarRow card={useAdhkarCardAt(null, new Date())} />;
}

function AdhkarRow({ card }: { card: AdhkarCardState }) {
  const j = useJariya();
  return (
    <View style={styles.pad}>
      <Card testID="adhkar-card-row" style={[styles.card, { direction: card.rtl ? 'rtl' : 'ltr' }]}>
        <HisnDial rtl={card.rtl} />
        <View style={styles.row}>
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
            style={({ pressed }) => [styles.main, pressed && styles.pressed]}
          >
            <EightPointStar />
            <View style={styles.texts}>
              <View style={styles.titles}>
                <HisnTitleAr text={card.titleAr} />
                {card.ar ? null : (
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.muted }]}>
                    {card.title}
                  </Text>
                )}
              </View>
              <View style={styles.lineRow}>
                {card.done ? (
                  <View testID="adhkar-card-done">
                    <Icon name="check" color={j.accent} size={16} />
                  </View>
                ) : null}
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.ink }]}>
                  {card.line}
                </Text>
              </View>
            </View>
          </Pressable>
          {/* Beside the row, not inside it: two buttons a screen reader can reach one after the other. */}
          <PortalButton label={copy.adhkar.openChapters} onPress={card.openChapters} />
        </View>
        {card.beads ? <BeadString total={card.beads.total} done={card.beads.done} /> : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  pressed: { opacity: 0.78 },
  card: { paddingStart: 16, paddingEnd: 10, paddingVertical: 10, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  main: { flex: 1, minHeight: 44, gap: 14, flexDirection: 'row', alignItems: 'center' },
  star: { alignItems: 'center', justifyContent: 'center' },
  square: { position: 'absolute', borderWidth: 1.25 },
  turned: { transform: [{ rotate: '45deg' }] },
  texts: { flex: 1 },
  titles: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 2 },
  title: { flexShrink: 1, fontFamily: typeTokens.ui, fontSize: 13, lineHeight: 18 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -4 },
  line: { flexShrink: 1, fontFamily: typeTokens.display, fontSize: 16, lineHeight: 21 },
});
