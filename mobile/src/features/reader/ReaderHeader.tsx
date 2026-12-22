import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useChipName } from './readerChrome';
import { hintDid } from '../hints/store';
import { useHintOn } from '../hints/useHint';
import { HintPulse } from '../hints/HintPulse';
import { MODE_SWITCH_HEIGHT, ReadingModeSwitch, useCompactHeader } from './ReadingModeSwitch';
import { useReaderSettings } from './readerSettings';
import { useStudyMenu } from './useStudyMenu';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';
import { MAX_FONT_SCALE, numeric, type as font } from '../../theme/type';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

export const HEADER_HEIGHT = 44;
/** The row's side padding where the screen has no notch at its side. */
const ROW_SIDE = 4;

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
  const layout = useReaderSettings((s) => s.layout);
  const name = useChipName(chapter, meta);
  const chipHinted = useHintOn('reader.surah');

  const isMushaf = layout === 'mushaf';
  const ink = j.ink;
  const muted = j.muted;
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const setShowWordMeanings = useReaderSettings((s) => s.setShowWordMeanings);
  // Below 360 pt the row has no room for the toggle; it moves into the More menu.
  // The portion badge takes the room the surah name needs, so on a phone Meanings then moves into More.
  const roomy = useContentDimensions().width >= (portion ? MEANINGS_WITH_PORTION_MIN_WIDTH : MEANINGS_MIN_WIDTH);
  const openMenu = useStudyMenu({ chapter, meta, onVoice, withMeanings: !roomy });
  const compact = useCompactHeader();
  const iconColor = j.soft;
  const borderColor = j.outline;

  return (
    <Glass
      kind="chrome"
      strength="bar"
      radius={0}
      style={[
        styles.header,
        { paddingTop: insets.top, minHeight: insets.top + HEADER_HEIGHT + (compact ? 0 : MODE_SWITCH_HEIGHT) },
      ]}
    >
      <View testID="reader-header-row" style={[styles.row, { paddingLeft: Math.max(ROW_SIDE, insets.left), paddingRight: Math.max(ROW_SIDE, insets.right) }]}>
        <Button icon="back" label={copy.readerBack} color={iconColor} onPress={onClose} />
        {portion && (
          <View accessible accessibilityLabel={portionLabel(portion)} style={[styles.portion, { borderColor }]}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.portionText, { color: ink }]}>
              {portion}
            </Text>
          </View>
        )}
        <HintPulse on={chipHinted} radius={22} inside style={styles.chipSlot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.chipLabel(name)}
          onPress={() => {
            // Before the navigation, so the hint is still on screen when it is marked done.
            hintDid('reader.surah');
            router.push('/reader/map');
          }}
          style={styles.chip}
        >
          <View style={[styles.chipStack, mushafSubtitle ? styles.chipStackTall : null, { borderColor }]}>
            <View style={styles.chipName}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.chipText, { color: ink }]}>
                {name}
              </Text>
              <View style={styles.chevronDown}>
                <Icon name="chevron" color={ink} size={12} mirror={false} />
              </View>
            </View>
            {mushafSubtitle && (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.chipSub, { color: muted }]}>
                {mushafSubtitle}
              </Text>
            )}
          </View>
        </Pressable>
        </HintPulse>
        {compact && <ReadingModeSwitch inRow />}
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
              onPress={openMenu}
            />
          </>
        )}
      </View>
      {!compact && <ReadingModeSwitch />}
    </Glass>
  );
}

/** The narrowest window whose header still fits the Meanings toggle beside the tafsir and More buttons. */
export const MEANINGS_MIN_WIDTH = 360;
/** The same, when today's portion badge is also in the row: below this the surah name was cut to "Fussil…". */
export const MEANINGS_WITH_PORTION_MIN_WIDTH = 440;

/** "2/5" as a spoken sentence. */
export const portionLabel = (portion: string): string => {
  const [done, total] = portion.split('/').map(Number);
  return copy.readerPortionProgress(done, total);
};

/** The surah chip, the Meanings toggle and the portion badge share one pill height and one text size. */
const PILL_HEIGHT = 34;
const PILL_FONT = 14;

const styles = StyleSheet.create({
  // The touch target stays 44 pt; the pill drawn inside it is PILL_HEIGHT, the same as the surah chip's.
  meanings: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 2 },
  meaningsPill: { height: PILL_HEIGHT, borderWidth: 1, borderRadius: PILL_HEIGHT / 2, paddingHorizontal: 14, justifyContent: 'center' },
  meaningsText: { fontFamily: font.uiSemiBold, fontSize: PILL_FONT },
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
    gap: 2,
  },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  portion: { borderWidth: 1, borderRadius: PILL_HEIGHT / 2, paddingHorizontal: 10, height: PILL_HEIGHT, justifyContent: 'center' },
  portionText: { fontFamily: font.uiSemiBold, fontSize: 12 },
  // The chip is a 44 pt touch target holding a PILL_HEIGHT outline, so it leaves a gap above the mode switch.
  chipSlot: { flex: 1, minWidth: 0 },
  chip: { minHeight: 44, paddingHorizontal: 2, justifyContent: 'center' },
  chipName: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chevronDown: { transform: [{ rotate: '90deg' }] },
  chipText: { flexShrink: 1, fontFamily: font.uiSemiBold, fontSize: PILL_FONT, textAlign: 'center' },
  chipStack: { height: PILL_HEIGHT, borderWidth: 1, borderRadius: PILL_HEIGHT / 2, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', gap: 1 },
  // Two lines (surah and page) on the Mushaf need the row's full height.
  chipStackTall: { height: 42, borderRadius: 21 },
  chipSub: { fontFamily: font.ui, fontSize: 12, textAlign: 'center', ...numeric },
});
