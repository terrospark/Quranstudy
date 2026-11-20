import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useChipName } from './readerChrome';
import { useReaderSettings } from './readerSettings';
import { readerMenuItems, showReaderMenu } from './readerMenu';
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
  /** "Page N, Juz' N" under the surah name in the Mushaf layout. */
  mushafSubtitle?: string;
}

function Button({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.button}>
      <Icon name={icon} color={j.soft} size={20} />
    </Pressable>
  );
}

/** Back, the surah that is playing (or open), tafsir, the map, more and close. */
export function ReaderHeader({ chapter, meta, onClose, portion, onTafsir, mushafSubtitle }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const name = useChipName(chapter, meta);

  return (
    <Glass kind="chrome" strength="bar" radius={0} style={[styles.header, { paddingTop: insets.top, minHeight: insets.top + HEADER_HEIGHT }]}>
      <Button icon="back" label={copy.readerBack} onPress={onClose} />
      {portion && (
        <View accessible accessibilityLabel={`Today’s portion: ${portion.replace('/', ' of ')} ayahs`} style={[styles.portion, { borderColor: j.outline }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.portionText, { color: j.ink }]}>
            {portion}
          </Text>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.chipLabel(name)}
        onPress={() => router.push('/reader/playback')}
        style={[styles.chip, { borderColor: j.outline }]}
      >
        <View style={styles.chipStack}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.chipText, { color: j.ink }]}>
            {name}
          </Text>
          {mushafSubtitle && (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.chipSub, { color: j.muted }]}>
              {mushafSubtitle}
            </Text>
          )}
        </View>
      </Pressable>
      {onTafsir && <Button icon="tafsir" label={copy.readerTafsir} onPress={onTafsir} />}
      <Button icon="map" label={copy.readerMap} onPress={() => router.push('/reader/map')} />
      <Button
        icon="more"
        label={copy.readerMore}
        onPress={() => showReaderMenu(readerMenuItems({ showTranslation, setShowTranslation, push: (p) => router.push(p as never) }))}
      />
      <Button icon="close" label={copy.readerClose} onPress={onClose} />
    </Glass>
  );
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    minHeight: HEADER_HEIGHT,
    paddingHorizontal: 4,
    gap: 2,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  portion: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' },
  portionText: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  chip: { flex: 1, minHeight: 44, minWidth: 0, borderWidth: 1, borderRadius: 22, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  chipText: { fontFamily: 'Inter-SemiBold', fontSize: 15, textAlign: 'center' },
  chipStack: { alignItems: 'center', justifyContent: 'center', gap: 1 },
  chipSub: { fontFamily: 'Inter-Regular', fontSize: 11, textAlign: 'center' },
});
