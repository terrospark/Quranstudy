import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { copy } from '../../../copy';
import { Icon } from '../../../ui/icons';
import { swiftUIScreens } from '../../../ui/swift/available';
import { getMushafStyle } from '../mushafStyles';
import { useReaderSettings } from '../readerSettings';
import { chromePalette, type ChromePalette } from './chromePalette';
import { FreeroamHeaderSwift } from './FreeroamHeaderSwift';
import { Slide } from './Slide';
import { TopScrim } from './TopScrim';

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
  /** Opens Quran search. */
  onSearch?: () => void;
  /** Reading on down: the header folds into a small capsule naming the surah and page. */
  compact?: boolean;
  /** Opens the header again from its compact capsule. */
  onReveal?: () => void;
}

/** What each header view is given: the props, the Mushaf style's bar colours and a compact flag that is always set. */
export type FreeroamHeaderViewProps = Omit<Props, 'compact' | 'onReveal'> & { palette: ChromePalette; compact: boolean; onReveal: () => void };

function Pill({ testID, label, onPress, fill, border, ink }: { testID: string; label: string; onPress: () => void; fill: string; border: string; ink: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.pill, { backgroundColor: fill, borderColor: border }]}
    >
      <Text numberOfLines={1} style={[styles.pillText, { color: ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Where glass is not available: a solid strip, which slides away as the compact capsule slides in. */
function FreeroamHeaderNative({ page, juz, chapterName, palette, compact, onBack, onOpenJuz, onOpenPage, onOpenSurah, onSwitchLayout, onSearch, onReveal }: FreeroamHeaderViewProps) {
  const insets = useSafeAreaInsets();
  const { strip, ink, active: fill, inkSoft: border } = palette;
  return (
    <View testID="freeroam-header" pointerEvents="box-none">
      <Slide shown={!compact} offset={-(insets.top + 80)}>
        <View style={[styles.strip, { paddingTop: insets.top + 6, backgroundColor: strip }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={onBack} style={styles.back}>
            <Icon name="back" color={ink} size={20} />
          </Pressable>
          <View style={styles.pills}>
            <Pill testID="freeroam-pill-juz" label={juz > 0 ? `Juz ${juz}` : 'Juz'} onPress={onOpenJuz} fill={fill} border={border} ink={ink} />
            <Pill testID="freeroam-pill-page" label={String(page)} onPress={onOpenPage} fill={fill} border={border} ink={ink} />
            <Pill testID="freeroam-pill-surah" label={chapterName} onPress={onOpenSurah} fill={fill} border={border} ink={ink} />
          </View>
          {onSearch && (
            <Pressable accessibilityRole="button" accessibilityLabel={copy.search} onPress={onSearch} style={styles.back}>
              <Icon name="search" color={ink} size={20} />
            </Pressable>
          )}
          {onSwitchLayout && (
            <Pressable accessibilityRole="button" accessibilityLabel="Switch to Study view" onPress={onSwitchLayout} style={styles.back}>
              <Icon name="list" color={ink} size={20} />
            </Pressable>
          )}
        </View>
      </Slide>
      <Slide shown={compact} offset={-(insets.top + 60)} style={[styles.compactRow, { top: insets.top + 6 }]}>
        <Pressable
          testID="freeroam-header-compact"
          accessibilityRole="button"
          accessibilityLabel={`${chapterName}, page ${page}`}
          onPress={onReveal}
          style={[styles.capsule, { backgroundColor: strip }]}
        >
          <Text numberOfLines={1} style={[styles.pillText, { color: ink }]}>{`${chapterName}  ·  ${page}`}</Text>
        </Pressable>
      </Slide>
    </View>
  );
}

/** The header over the scroll, in the Mushaf style's bar colour: back, then Juz, page and surah pills that open the map. */
export const FreeroamHeader = memo(function FreeroamHeader({ compact = false, onReveal, ...rest }: Props) {
  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const insets = useSafeAreaInsets();
  const props: FreeroamHeaderViewProps = { ...rest, palette: chromePalette(style), compact, onReveal: onReveal ?? (() => undefined) };
  return (
    <>
      <TopScrim colour={style.page} height={insets.top + 28} />
      {swiftUIScreens() ? <FreeroamHeaderSwift {...props} /> : <FreeroamHeaderNative {...props} />}
    </>
  );
});

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  pills: { flex: 1, flexDirection: 'row', gap: 8 },
  pill: { flexShrink: 1, minHeight: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  compactRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  capsule: { minHeight: 34, paddingHorizontal: 16, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
