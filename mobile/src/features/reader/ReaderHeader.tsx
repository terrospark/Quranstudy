import { router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useChipName } from './readerChrome';
import { MODE_SWITCH_HEIGHT, ReadingModeSwitch } from './ReadingModeSwitch';
import { useReaderSettings } from './readerSettings';
import { getMushafStyle } from './mushafStyles';
import { useStartPortionHere } from '../river/useStartPortionHere';
import { readerMenuItems, showReaderMenu } from './readerMenu';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';
import { MAX_FONT_SCALE } from '../../theme/type';

export const HEADER_HEIGHT = 44;


interface Props {
  chapter: number;
  meta: Chapter | undefined;
  onClose: () => void;
  /** Today's portion in this surah, "2/5", when there is one. */
  portion?: string;
  /** Opens the tafsir for the ayah in view. */
  onTafsir?: () => void;
  onVoice?: () => void;
  /** "Page N, Juz' N" under the surah name in the Mushaf layout. */
  mushafSubtitle?: string;
}

function Button({ icon, label, onPress, color }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  const j = useJariya();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.button}>
      <Icon name={icon} color={color ?? j.soft} size={20} />
    </Pressable>
  );
}

/** Back, the surah that is playing (or open), tafsir, the map, more and close. */
export function ReaderHeader({ chapter, meta, onClose, portion, onTafsir, onVoice, mushafSubtitle }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const layout = useReaderSettings((s) => s.layout);
  const mushafStyle = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const name = useChipName(chapter, meta);
  const startPortion = useStartPortionHere(chapter);

  const isMushaf = layout === 'mushaf';
  const ink = isMushaf ? mushafStyle.ink : j.ink;
  const muted = isMushaf ? mushafStyle.muted : j.muted;
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const setShowWordMeanings = useReaderSettings((s) => s.setShowWordMeanings);
  // Below 360 pt the row has no room for the toggle; it moves into the More menu.
  const roomy = useWindowDimensions().width >= MEANINGS_MIN_WIDTH;
  const iconColor = isMushaf ? mushafStyle.ink : j.soft;
  const borderColor = isMushaf ? mushafStyle.pillBorder : j.outline;

  return (
    <Glass
      kind="chrome"
      strength="bar"
      radius={0}
      style={[
        styles.header,
        { paddingTop: insets.top, minHeight: insets.top + HEADER_HEIGHT + MODE_SWITCH_HEIGHT },
        isMushaf && { backgroundColor: mushafStyle.pill, borderBottomColor: mushafStyle.pillBorder },
      ]}
    >
      <View style={styles.row}>
        <Button icon="back" label={copy.readerBack} color={iconColor} onPress={onClose} />
        {portion && (
          <View accessible accessibilityLabel={portionLabel(portion)} style={[styles.portion, { borderColor }]}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.portionText, { color: ink }]}>
              {portion}
            </Text>
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.chipLabel(name)}
          onPress={() => router.push('/reader/map')}
          style={[styles.chip, { borderColor }]}
        >
          <View style={styles.chipStack}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.chipText, { color: ink }]}>
              {`${name} ▾`}
            </Text>
            {mushafSubtitle && (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.chipSub, { color: muted }]}>
                {mushafSubtitle}
              </Text>
            )}
          </View>
        </Pressable>
        {/* The Mushaf keeps just Back and the surah name: tafsir, settings and the rest are in the bar's More list. */}
        {!isMushaf && (
          <>
            {roomy && (
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={copy.readerMeanings}
              accessibilityState={{ checked: showWordMeanings }}
              onPress={() => setShowWordMeanings(!showWordMeanings)}
              style={styles.meanings}
            >
              <View style={[styles.meaningsPill, { borderColor: showWordMeanings ? j.accent : borderColor, backgroundColor: showWordMeanings ? withAlpha(j.accent, 0.12) : 'transparent' }]}>
                <Text maxFontSizeMultiplier={1.2} style={[styles.meaningsText, { color: showWordMeanings ? j.accent : iconColor }]}>
                  {copy.readerMeanings}
                </Text>
              </View>
            </Pressable>
          )}
          {onTafsir && <Button icon="tafsir" label={copy.readerTafsir} color={iconColor} onPress={onTafsir} />}
            <Button
              icon="more"
              label={copy.readerMore}
              color={iconColor}
              onPress={() => showReaderMenu(readerMenuItems({ translation: { shown: showTranslation, set: setShowTranslation }, push: (p) => router.push(p as never), onVoice, portion: startPortion, meanings: roomy ? undefined : { shown: showWordMeanings, set: setShowWordMeanings } }))}
            />
          </>
        )}
      </View>
      <ReadingModeSwitch />
    </Glass>
  );
}

/** The narrowest window whose header still fits the Meanings toggle beside the tafsir and More buttons. */
export const MEANINGS_MIN_WIDTH = 360;

/** "2/5" as a spoken sentence. */
export const portionLabel = (portion: string): string => {
  const [done, total] = portion.split('/').map(Number);
  return copy.readerPortionProgress(done, total);
};

const styles = StyleSheet.create({
  meanings: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 2 },
  meaningsPill: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  meaningsText: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    minHeight: HEADER_HEIGHT,
    paddingHorizontal: 4,
    gap: 2,
  },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  portion: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' },
  portionText: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  chip: { flex: 1, minHeight: 44, minWidth: 0, borderWidth: 1, borderRadius: 22, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  chipText: { fontFamily: 'Inter-SemiBold', fontSize: 15, textAlign: 'center' },
  chipStack: { alignItems: 'center', justifyContent: 'center', gap: 1 },
  chipSub: { fontFamily: 'Inter-Regular', fontSize: 11, textAlign: 'center' },
});
