import { StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useReaderSettings } from './readerSettings';

/** Above the first ayah, until the learner first touches a word: what touching one does. */
export function ThreadHint({ color }: { color?: string }) {
  const j = useJariya();
  const seen = useReaderSettings((s) => s.threadHintSeen);
  if (seen) return null;
  return (
    <View style={styles.hint}>
      <Text style={[styles.text, { color: color ?? j.soft }]}>{copy.rootThreadIntro}</Text>
    </View>
  );
}

/** Under the last ayah: whose translation this is, and where word meanings and roots come from. */
export function StudyCredit({ translation, color }: { translation: string | null; color?: string }) {
  const j = useJariya();
  return (
    <Text style={[styles.text, styles.credit, { color: color ?? j.soft }]}>
      {translation ? `${copy.creditTranslation(translation)} ${copy.creditWordsAndRoots}` : copy.creditWordsAndRoots}
    </Text>
  );
}

const styles = StyleSheet.create({
  hint: { paddingHorizontal: 20, paddingBottom: 12 },
  text: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  credit: { paddingHorizontal: 20, paddingBottom: 14 },
});
