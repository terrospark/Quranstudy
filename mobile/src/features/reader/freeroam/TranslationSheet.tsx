import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { useVerses } from '../../../api/queries';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { Icon } from '../../../ui/icons';
import { chapterIdOf } from '../mushafPages';
import { useReaderSettings } from '../readerSettings';
import { translationForDisplay } from '../VerseTile';
import { sheet } from '../sheetStyles';

/** The English of one ayah, in a sheet over the scroll. `verseKey` null keeps it closed. */
export function TranslationSheet({ verseKey, onClose }: { verseKey: string | null; onClose: () => void }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const translationId = useReaderSettings((s) => s.translationId);
  const verses = useVerses(verseKey ? chapterIdOf(verseKey) : 0, translationId).data;
  const verse = verseKey ? verses?.find((v) => v.verseKey === verseKey) : undefined;
  const raw = verse?.translations?.[0]?.text;
  return (
    <Modal visible={verseKey !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel={copy.cancel} style={styles.scrim} onPress={onClose} />
      <View style={[styles.panel, { backgroundColor: j.card, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.head}>
          <Text style={[sheet.label, { color: j.muted }]}>{verseKey ?? ''}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onClose} hitSlop={8}>
            <Icon name="close" color={j.soft} size={20} />
          </Pressable>
        </View>
        <ScrollView>
          <Text style={[styles.text, { color: j.ink }]}>{raw ? translationForDisplay(raw) : copy.freeroamTranslationLoading}</Text>
          {verse?.translations?.[0]?.resourceName ? (
            <Text style={[styles.source, { color: j.muted }]}>{verse.translations[0].resourceName}</Text>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  panel: { maxHeight: '55%', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, gap: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  text: { fontFamily: 'Inter-Regular', fontSize: 17, lineHeight: 26 },
  source: { fontFamily: 'Inter-Medium', fontSize: 12, marginTop: 12 },
});
