import { StyleSheet, View } from 'react-native';
import { useJariya } from '../../theme/theme';

/** Three stacked rounded cards, Jariya's own mark for the Words list (spec §6.5). */
export function WordsIllustration({ size = 44 }: { size?: number }) {
  const j = useJariya();
  const s = size;
  return (
    <View testID="words-illustration" style={{ width: s, height: s }}>
      <View style={[styles.card, { width: s * 0.78, height: s * 0.6, left: s * 0.11, top: s * 0.3, backgroundColor: j.track, borderColor: j.cardBorder }]} />
      <View style={[styles.card, { width: s * 0.84, height: s * 0.6, left: s * 0.08, top: s * 0.18, backgroundColor: j.card, borderColor: j.cardBorder }]} />
      <View style={[styles.card, { width: s * 0.9, height: s * 0.6, left: s * 0.05, top: s * 0.04, backgroundColor: j.goldBadge, borderColor: j.cardBorder }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', borderRadius: 8, borderWidth: 1 },
});
