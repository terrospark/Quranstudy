import { StyleSheet } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { text } from '../theme/scale';

/** The card on its own, for screens that draw their own system title. */
export function ComingSoonCard() {
  const j = useJariya();
  return (
    <Glass style={styles.card}>
      <Text style={[styles.text, { color: j.soft }]}>Coming in the next update</Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 20 },
  text: { fontFamily: 'Inter-Regular', ...text.body },
});
