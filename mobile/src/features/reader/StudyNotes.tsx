import { StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useReaderSettings } from './readerSettings';

/** Under the first ayah, until the learner first touches a word: what touching one does. */
export function ThreadHint({ color }: { color?: string }) {
  const j = useJariya();
  const seen = useReaderSettings((s) => s.threadHintSeen);
  if (seen) return null;
  return (
    <View style={styles.hint}>
      <Text style={[styles.text, { color: color ?? j.soft }]}>{copy.studyHint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { paddingHorizontal: 20, paddingVertical: 12 },
  text: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
