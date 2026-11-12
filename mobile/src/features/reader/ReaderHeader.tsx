import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChapters } from '../../api/queries';
import type { Chapter } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { useReaderSettings } from './readerSettings';
import { readerMenuItems, showReaderMenu } from './readerMenu';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';

export const HEADER_HEIGHT = 44;

interface Props {
  chapter: number;
  meta: Chapter | undefined;
  onClose: () => void;
  /** Today's portion in this surah, "2/5", when there is one. */
  portion?: string;
}

function Button({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.button}>
      <Icon name={icon} color={j.soft} size={20} />
    </Pressable>
  );
}

/** Back, the surah that is playing (or open), the map, more and close. */
export function ReaderHeader({ chapter, meta, onClose, portion }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const playingChapter = usePlayer((s) => (s.verseKey !== null ? s.chapter : null));
  const chapters = useChapters().data;
  const shown = playingChapter !== null && playingChapter !== chapter ? chapters?.find((c) => c.id === playingChapter) : meta;
  const name = shown?.nameSimple ?? `Surah ${playingChapter ?? chapter}`;

  return (
    <Glass kind="chrome" strength="bar" radius={0} style={[styles.header, { paddingTop: insets.top, height: insets.top + HEADER_HEIGHT }]}>
      <Button icon="back" label={copy.readerBack} onPress={onClose} />
      {portion && (
        <View accessible accessibilityLabel={`Today’s portion: ${portion.replace('/', ' of ')} ayahs`} style={[styles.portion, { borderColor: j.outline }]}>
          <Text maxFontSizeMultiplier={1.3} style={[styles.portionText, { color: j.ink }]}>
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
        <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.chipText, { color: j.ink }]}>
          {name}
        </Text>
      </Pressable>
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
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 2,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  portion: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 8, minHeight: 28, justifyContent: 'center' },
  portionText: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  chip: { flex: 1, minHeight: 44, minWidth: 0, borderWidth: 1, borderRadius: 22, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  chipText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
});
