import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { isRtl } from '../../i18n/language';
import { useLanguageCode } from '../../i18n/store';
import { copy } from '../../copy';
import { colourGap } from '../../theme/dye';
import { useLook } from '../../theme/look';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { HisnTitleAr } from '../adhkar/AdhkarCard';
import { LacquerGround, useLacquer } from '../adhkar/Lacquer';
import { useSampleAyat } from '../reader/useSampleAyat';
import { MushafAyah } from '../teacher/MushafAyah';
import { HeroBackdrop } from '../today/HeroBackdrop';
import { heroColours } from '../today/heroColours';
import { BAND_HEIGHT, StreakBand } from '../today/StreakBand';
import type { BandLink } from '../today/streakBand';

const LINKS: BandLink[] = ['done', 'done', 'done', 'grace', 'done', 'done', 'open', 'ahead'];
/** Past this the app's own colour is plainly not the one picked, so the preview says why. */
const MOVED = 0.04;

/**
 * Today in small, in the look being chosen: portion card, streak, Hisnul Muslim cover and a row, so
 * everything the one colour touches is seen together. Render it inside LookPreview, which gives it the
 * draft instead of the saved look.
 */
export function LookPreviewCard() {
  const j = useJariya();
  const c = heroColours(j);
  const l = useLacquer();
  const picked = useLook('colour');
  const rtl = isRtl(useLanguageCode());
  const { verse } = useSampleAyat();
  const basmala = verse(1);
  const [width, setWidth] = useState(0);
  return (
    <View
      testID="look-preview"
      accessibilityLabel={copy.customizePreview}
      style={[styles.page, { backgroundColor: j.bg, borderColor: j.cardBorder }]}
    >
      <View style={[styles.hero, { backgroundColor: c.fill }]}>
        <HeroBackdrop fill={c.fill} ink={c.ink} metal={j.gold} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: c.ink }]}>
          {copy.todayPortion}
        </Text>
        <View style={styles.arabic}>{basmala ? <MushafAyah verse={basmala} size={18} ink={c.ink} asOne /> : null}</View>
        <View style={[styles.button, { backgroundColor: c.buttonFill }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonLabel, { color: c.buttonInk }]}>
            {copy.previewSampleTitle}
          </Text>
        </View>
      </View>
      <View style={[styles.streak, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.ink }]}>
          {copy.journeyStreak}
        </Text>
        <View style={styles.band} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
          {width > 0 ? <StreakBand links={LINKS} width={width} rtl={rtl} /> : null}
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.cover}>
          <LacquerGround radius={16} l={l} />
          <HisnTitleAr text={copy.adhkar.bookTitleAr} size={18} color={l.metal} maxScale={1.2} />
        </View>
        <View style={[styles.item, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
          <View style={[styles.icon, { backgroundColor: j.tintFill }]}>
            <Icon name="book" color={j.tintInk} size={20} />
          </View>
          <View style={[styles.dot, { backgroundColor: j.buttonFill }]} />
        </View>
      </View>
      {picked && Math.max(colourGap(picked, j.buttonFill), colourGap(picked, c.fill)) > MOVED ? (
        <Text testID="look-adjusted" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
          {copy.customizeAdjusted}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10, overflow: 'hidden' },
  hero: { borderRadius: 18, padding: 12, gap: 4, overflow: 'hidden' },
  eyebrow: { fontFamily: font.uiSemiBold, fontSize: 12 },
  // Holds the line's room until the ayah arrives.
  arabic: { minHeight: 42, justifyContent: 'center' },
  button: { alignSelf: 'flex-start', marginTop: 4, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 },
  buttonLabel: { fontFamily: font.uiSemiBold, fontSize: 13 },
  streak: { borderRadius: 16, borderWidth: 1, padding: 10, gap: 6 },
  label: { fontFamily: font.uiSemiBold, fontSize: 13 },
  band: { height: BAND_HEIGHT },
  row: { flexDirection: 'row', gap: 10 },
  cover: { flex: 1, minHeight: 64, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 8 },
  item: { flex: 1, minHeight: 64, borderRadius: 16, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 34, height: 20, borderRadius: 10 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
});
