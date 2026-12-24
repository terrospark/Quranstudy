import type { Verse } from '../../api/types';
import { MushafWordText } from '../teacher/MushafAyah';
import { MushafFaceGroup, ROW_HOLD_MS } from './MushafFace';
import { useSampleAyat } from './useSampleAyat';
import { router } from '../../navigation/router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { haptics } from '../../haptics';
import { t } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { MUSHAF_PAPER_IDS, useMushafStyle, type MushafPaperId, type MushafStyle, type MushafStyleId } from './mushafStyles';
import { useReaderSettings } from './readerSettings';
import { quranLtr } from '../../ui/quranDirection';
import { SURAH_NAME_FONT, surahNameGlyph } from './surahNameGlyph';

/** One tiny line of the page: the ayah's words, close together. */
function ThumbLine({ verse, ink }: { verse: Verse | undefined; ink: string }) {
  return (verse?.words ?? [])
    .filter((w) => w.charType === 'word')
    .map((w) => <MushafWordText key={w.position} word={w} size={9} maxScale={1} line={1.5} color={ink} />);
}

/** A miniature of the printed page: banner, basmala, three lines and an ayah medallion. */
function Thumbnail({ s }: { s: MushafStyle }) {
  // The opening of Al-Fatihah, read from the reader's verses; nothing here is typed.
  const { verse } = useSampleAyat();
  return (
    <View
      style={[
        styles.thumb,
        { backgroundColor: s.page, borderColor: s.isDark ? '#2E333D' : '#D8D4CC' },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.thumbSpine, { backgroundColor: s.spine }]} />
      <View style={[styles.thumbBanner, { borderColor: s.bannerFrame, backgroundColor: s.bannerBand }]}>
        <View style={[styles.thumbCartouche, { borderColor: s.bannerFrame, backgroundColor: s.bannerCartouche }]}>
          <Text
            style={{
              color: s.bannerNameInk,
              fontSize: 12,
              lineHeight: 13,
              fontFamily: SURAH_NAME_FONT,
              textAlign: 'center',
              includeFontPadding: false,
            }}
            allowFontScaling={false}
            accessibilityLanguage="ar"
            accessibilityLabel="سُورَةُ الفاتحة"
          >
            {surahNameGlyph(1)}
          </Text>
        </View>
      </View>
      <MushafFaceGroup words={[1, 2, 3, 4].flatMap((n) => verse(n)?.words ?? [])} wait={ROW_HOLD_MS}>
      <View style={styles.thumbLine}>
        <ThumbLine verse={verse(1)} ink={s.ink} />
      </View>
      {[2, 3, 4].map((ayah, i) => (
        <View key={i} style={styles.thumbLine}>
          <ThumbLine verse={verse(ayah)} ink={s.ink} />
          {i === 1 && (
            <View style={[styles.thumbMedallion, { borderColor: s.medallion }]}>
              <Text style={{ color: s.medallionInk, fontSize: 6.5 }}>٣</Text>
            </View>
          )}
        </View>
      ))}
      </MushafFaceGroup>
    </View>
  );
}

/** One paper: its name, palette and a miniature. "Match app" is drawn from the live app theme. */
function PaperCard({ id }: { id: MushafPaperId }) {
  const j = useJariya();
  const s = useMushafStyle(id);
  const selected = useReaderSettings((state) => state.mushafStyle === id);
  const setStyle = useReaderSettings((state) => state.setMushafStyle);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={s.name}
      accessibilityState={{ selected }}
      onPress={() => {
        void haptics.select();
        // The store types the four printed papers; "Match app" is saved under its own id.
        setStyle(id as MushafStyleId);
        router.back();
      }}
      style={[
        styles.card,
        {
          backgroundColor: j.card,
          borderColor: selected ? j.accent : j.outline,
          borderWidth: selected ? 2 : 1,
        },
      ]}
    >
      <View style={styles.cardBody}>
        {selected && (
          <View style={[styles.badgePill, { backgroundColor: `${j.accent}1A` }]}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.badge, { color: j.accent }]}>{t('mushafPaper.active')}</Text>
          </View>
        )}
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: j.ink }]}>{s.name}</Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.description, { color: j.muted }]}>{s.description}</Text>
        <View style={styles.paletteStrip} accessibilityElementsHidden>
          <View style={[styles.paletteDot, { backgroundColor: s.page, borderColor: s.rule }]} />
          <View style={[styles.paletteDot, { backgroundColor: s.bannerFrame, borderColor: s.bannerFrame }]} />
          <View style={[styles.paletteDot, { backgroundColor: s.medallion, borderColor: s.medallion }]} />
          <View style={[styles.paletteDot, { backgroundColor: s.highlight, borderColor: s.rule }]} />
        </View>
      </View>
      <Thumbnail s={s} />
    </Pressable>
  );
}

/** The "Choose Mushaf" picker: pick the printed page's paper and ornament scheme. */
export function MushafStylePicker() {
  const j = useJariya();
  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: j.bg }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>{t('mushafPaper.choose')}</Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.muted }]}>
        {t('mushafPaper.chooseBody')}
      </Text>
      {MUSHAF_PAPER_IDS.map((id) => <PaperCard key={id} id={id} />)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, gap: 14 },
  title: { fontFamily: font.display, fontSize: 28, marginTop: 8 },
  hint: { fontFamily: font.ui, fontSize: 14, marginTop: -6, marginBottom: 4 },
  card: { borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  cardBody: { flex: 1, gap: 6 },
  badgePill: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badge: { fontFamily: font.uiSemiBold, fontSize: 10, letterSpacing: 0.8 },
  name: { fontFamily: font.uiSemiBold, fontSize: 17 },
  description: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  paletteStrip: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  paletteDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1 },
  thumb: {
    width: 108,
    height: 148,
    borderRadius: 10,
    padding: 7,
    gap: 4,
    overflow: 'hidden',
    borderWidth: 1,
  },
  thumbSpine: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 6 },
  thumbBanner: { borderWidth: 1, borderRadius: 2, height: 18, alignItems: 'center', justifyContent: 'center' },
  thumbCartouche: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 5 },
  thumbLine: { ...quranLtr, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 14 },
  thumbMedallion: { borderWidth: 1, borderRadius: 7, width: 13, height: 13, alignItems: 'center', justifyContent: 'center' },
});
