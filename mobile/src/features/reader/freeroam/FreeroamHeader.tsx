import { memo, type Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { copy } from '../../../copy';
import { Icon } from '../../../ui/icons';
import { readerSwiftUI } from '../../../ui/swift/readerLook';
import { useGuideTarget, type GuideNode } from '../guide/targets';
import { useMushafStyle } from '../mushafStyles';
import { useReaderSettings } from '../readerSettings';
import { useChromePalette, type ChromePalette } from './chromePalette';
import { FreeroamHeaderSwift } from './FreeroamHeaderSwift';
import { ReadingModeSwitch } from '../ReadingModeSwitch';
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
  /** Carries the Study / Mushaf / Free roam switch under the bar, tucking away with it. */
  modeSwitch?: boolean;
}

/** What each header view is given: the props, the Mushaf style's bar colours and a compact flag that is always set. */
export type FreeroamHeaderViewProps = Omit<Props, 'compact' | 'onReveal'> & { palette: ChromePalette; compact: boolean; onReveal: () => void };

function Pill({ testID, label, onPress, fill, border, ink, targetRef }: { testID: string; label: string; onPress: () => void; fill: string; border: string; ink: string; targetRef?: Ref<GuideNode> }) {
  return (
    <Pressable
      ref={targetRef}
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
function FreeroamHeaderNative({ page, juz, chapterName, palette, compact, onBack, onOpenJuz, onOpenPage, onOpenSurah, onSearch, onReveal, modeSwitch }: FreeroamHeaderViewProps) {
  const insets = useSafeAreaInsets();
  const { strip, ink, active: fill, inkSoft: border } = palette;
  const surahTarget = useGuideTarget('surah');
  return (
    <View testID="freeroam-header" pointerEvents="box-none">
      <Slide shown={!compact} offset={-(insets.top + 140)}>
        <View style={[styles.sheet, { paddingTop: insets.top + 6, backgroundColor: strip }]}>
        <View style={styles.strip}>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={onBack} style={styles.back}>
            <Icon name="back" color={ink} size={20} />
          </Pressable>
          <View style={styles.pills}>
            <Pill testID="freeroam-pill-juz" label={juz > 0 ? `Juz ${juz}` : 'Juz'} onPress={onOpenJuz} fill={fill} border={border} ink={ink} />
            <Pill testID="freeroam-pill-page" label={String(page)} onPress={onOpenPage} fill={fill} border={border} ink={ink} />
            <Pill testID="freeroam-pill-surah" targetRef={surahTarget} label={chapterName} onPress={onOpenSurah} fill={fill} border={border} ink={ink} />
          </View>
          {onSearch && (
            <Pressable accessibilityRole="button" accessibilityLabel={copy.search} onPress={onSearch} style={styles.back}>
              <Icon name="search" color={ink} size={20} />
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onBack} style={styles.back}>
            <Icon name="close" color={ink} size={20} />
          </Pressable>
        </View>
        {/* The switch is part of the strip, in its colours, so it never floats loose over the page. */}
        {modeSwitch && (
          <View style={styles.modeRow}>
            <ReadingModeSwitch bare />
          </View>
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
  const style = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const insets = useSafeAreaInsets();
  const props: FreeroamHeaderViewProps = { ...rest, palette: useChromePalette(), compact, onReveal: onReveal ?? (() => undefined) };
  return (
    <>
      <TopScrim colour={style.page} height={insets.top + 28} />
      {readerSwiftUI() ? <FreeroamHeaderSwift {...props} /> : <FreeroamHeaderNative {...props} />}
    </>
  );
});

const styles = StyleSheet.create({
  sheet: { paddingBottom: 10, gap: 8 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  modeRow: { paddingHorizontal: 12 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  pills: { flex: 1, flexDirection: 'row', gap: 8 },
  pill: { flexShrink: 1, minHeight: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  compactRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  capsule: { minHeight: 34, paddingHorizontal: 16, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
