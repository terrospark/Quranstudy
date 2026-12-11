import { router } from 'expo-router';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';

interface Props {
  visible: boolean;
  onClose: () => void;
}

/**
 * Lightweight Reference drawer reachable from the Learn header (Q2 / ADR 0008).
 * Keeps My Lexicon & Roots (/practice/vocabulary) and Grammar Rule Cards (/practice/grammar)
 * one tap away without cluttering the unified Teacher Engine feed.
 */
export function ReferenceDrawer({ visible, onClose }: Props) {
  const j = useJariya();

  const go = (path: '/practice/vocabulary' | '/practice/grammar') => {
    void haptics.select();
    onClose();
    router.push(path);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={copy.cancel}>
        <Pressable
          style={[styles.sheet, { backgroundColor: j.card, borderColor: j.outline }]}
          onPress={(e) => e.stopPropagation()}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.teacherReference}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => go('/practice/vocabulary')}
            style={[styles.row, { borderColor: j.outline, backgroundColor: j.surface }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowText, { color: j.ink }]}>
              {copy.teacherReferenceLexicon}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => go('/practice/grammar')}
            style={[styles.row, { borderColor: j.outline, backgroundColor: j.surface }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowText, { color: j.ink }]}>
              {copy.teacherReferenceGrammar}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, padding: 20, gap: 12 },
  title: { fontSize: 18, fontWeight: '700' },
  row: { minHeight: 52, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' },
  rowText: { fontSize: 15, fontWeight: '600' },
});
