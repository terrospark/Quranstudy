import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useReaderSettings } from './readerSettings';
import { readerMenuItems, showReaderMenu } from './readerMenu';
import { useJariya } from '../../theme/theme';
import { Icon, type IconName } from '../../ui/icons';
import { useBookmark } from './readerChrome';
import { MAX_FONT_SCALE } from '../../theme/type';

export const HEADER_HEIGHT = 44;

interface Props {
  chapter: number;
  meta: Chapter | undefined;
  onClose: () => void;
  visibleVerse?: () => number | null;
  onTafsir?: () => void;
}

function Button({ icon, label, onPress, text }: { icon?: IconName; label: string; onPress: () => void; text?: string }) {
  const j = useJariya();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.button}>
      {text ? <Text style={[styles.aa, { color: j.ink }]}>{text}</Text> : icon ? <Icon name={icon} color={j.ink} size={20} /> : null}
    </Pressable>
  );
}

/** Plain Back / surah / Aa / more reader header. */
export function ReaderHeader({ chapter, meta, onClose, visibleVerse = () => null, onTafsir }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const bookmark = useBookmark(chapter, visibleVerse);
  const name = meta?.nameSimple ?? `Surah ${chapter}`;
  const openMore = () =>
    showReaderMenu(
      readerMenuItems({
        showTranslation,
        setShowTranslation,
        push: (path) => router.push(path as never),
        infoPath: `/reader/info?chapter=${chapter}`,
        onTafsir,
        onBookmark: bookmark,
      }),
    );

  return (
    <View style={[styles.header, { paddingTop: insets.top, minHeight: insets.top + HEADER_HEIGHT, backgroundColor: j.bg, borderBottomColor: j.outline }]}>
      <Button icon="back" label={copy.readerBack} onPress={onClose} />
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        numberOfLines={1}
        pointerEvents="none"
        style={[styles.title, { color: j.ink }]}
      >
        {name}
      </Text>
      <Button text="Aa" label="Reader settings" onPress={() => router.push('/reader/settings')} />
      <Button icon="more" label={copy.readerMore} onPress={openMore} />
    </View>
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
    minHeight: HEADER_HEIGHT,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { position: 'absolute', left: 96, right: 96, textAlign: 'center', fontFamily: 'Fraunces-SemiBold', fontSize: 16 },
  aa: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
});
