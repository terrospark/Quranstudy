import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { copy } from '../../../copy';
import { Icon } from '../../../ui/icons';
import { getMushafStyle } from '../mushafStyles';
import { useReaderSettings } from '../readerSettings';

interface Props {
  page: number;
  juz: number;
  chapterName: string;
  onBack: () => void;
  onOpenJuz: () => void;
  onOpenPage: () => void;
  onOpenSurah: () => void;
  /** Leaves Freeroam for the Study view. */
  onSwitchLayout?: () => void;
}

const HEADER_INK = '#FFFFFF';
/** Majeed's strip is green on every page colour; the night style's own banner colour is gold, so it gets a deep green here. */
const NIGHT_STRIP = '#14573F';

/** The strip colour for the header and the bar under the scroll. */
export const freeroamStripColour = (style: { isDark: boolean; bannerFrame: string }) => (style.isDark ? NIGHT_STRIP : style.bannerFrame);

function Pill({ testID, label, onPress, fill, border }: { testID: string; label: string; onPress: () => void; fill: string; border: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.pill, { backgroundColor: fill, borderColor: border }]}
    >
      <Text numberOfLines={1} style={styles.pillText}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The green strip over the scroll: back, then Juz, page and surah pills that open the map. */
export const FreeroamHeader = memo(function FreeroamHeader({ page, juz, chapterName, onBack, onOpenJuz, onOpenPage, onOpenSurah, onSwitchLayout }: Props) {
  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const insets = useSafeAreaInsets();
  const fill = 'rgba(255,255,255,0.16)';
  const border = 'rgba(255,255,255,0.32)';
  return (
    <View testID="freeroam-header" style={[styles.strip, { paddingTop: insets.top + 6, backgroundColor: freeroamStripColour(style) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={onBack} style={styles.back}>
        <Icon name="back" color={HEADER_INK} size={20} />
      </Pressable>
      <View style={styles.pills}>
        <Pill testID="freeroam-pill-juz" label={juz > 0 ? `Juz ${juz}` : 'Juz'} onPress={onOpenJuz} fill={fill} border={border} />
        <Pill testID="freeroam-pill-page" label={String(page)} onPress={onOpenPage} fill={fill} border={border} />
        <Pill testID="freeroam-pill-surah" label={chapterName} onPress={onOpenSurah} fill={fill} border={border} />
      </View>
      {onSwitchLayout && (
        <Pressable accessibilityRole="button" accessibilityLabel="Switch to Study view" onPress={onSwitchLayout} style={styles.back}>
          <Icon name="list" color={HEADER_INK} size={20} />
        </Pressable>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  pills: { flex: 1, flexDirection: 'row', gap: 8 },
  pill: { flexShrink: 1, minHeight: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pillText: { color: HEADER_INK, fontFamily: 'Inter-SemiBold', fontSize: 13 },
});
