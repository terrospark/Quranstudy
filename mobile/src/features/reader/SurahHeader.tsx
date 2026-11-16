import { PixelRatio, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { Chapter } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { wordGeometry } from './geometry';
import { arabicFace } from './script';
import type { Script } from './readerSettings';
import { MAX_FONT_SCALE } from '../../theme/type';

const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';

interface Props {
  /** The page style's text colour; the theme ink when not given. */
  textColor?: string;
  chapter: Chapter | undefined;
  chapterId: number;
  /** The surah does not carry the basmala as its first ayah, so it is shown above. */
  showBismillah: boolean;
  fontScale: number;
  script?: Script;
}

/** Centered surah name, small-caps meaning, and Bismillah with a single hairline. */
export function SurahHeader({ chapter, chapterId, showBismillah, fontScale, script = 'uthmani', textColor }: Props) {
  const j = useJariya();
  const ink = textColor ?? j.ink;
  const g = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false);
  const face = arabicFace(script);
  return (
    <View style={styles.root}>
      {chapter ? (
        <Text
          accessibilityRole="header"
          accessibilityLanguage="ar"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.name, { color: ink }]}
        >
          {chapter.nameArabic}
        </Text>
      ) : (
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.nameLatin, { color: ink }]}>
          {`Surah ${chapterId}`}
        </Text>
      )}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
        {chapter ? `${chapter.nameSimple}  ·  ${chapter.translatedName}`.toLocaleUpperCase() : 'THE QURAN'}
      </Text>
      <View testID="surah-header-hairline" style={[styles.hairline, { backgroundColor: j.outline }]} accessible={false} />
      {showBismillah && (
        <Text
          accessibilityLanguage="ar"
          allowFontScaling={false}
          style={[styles.bismillah, { color: ink, fontFamily: face.family, fontSize: g.arabicFont, lineHeight: g.arabicLine }]}
        >
          {BISMILLAH}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, alignItems: 'center' },
  name: { fontFamily: 'NotoKufiArabic-SemiBold', fontSize: 28, writingDirection: 'rtl', textAlign: 'center' },
  nameLatin: { fontFamily: 'Fraunces-SemiBold', fontSize: 24, textAlign: 'center' },
  label: { marginTop: 6, fontFamily: 'Inter-Medium', fontSize: 11, letterSpacing: 0.8, textAlign: 'center', textTransform: 'uppercase' },
  hairline: { alignSelf: 'stretch', height: StyleSheet.hairlineWidth, marginTop: 10 },
  bismillah: { textAlign: 'center', writingDirection: 'rtl', paddingTop: 12, paddingBottom: 4 },
});
