import { StyleSheet, Text } from 'react-native';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { LargeTitle } from './LargeTitle';
import { ProfileButton } from './ProfileButton';

/** The card on its own, for screens that draw their own system title. */
export function ComingSoonCard() {
  const j = useJariya();
  return (
    <Glass style={styles.card}>
      <Text style={[styles.text, { color: j.soft }]}>Coming in the next update</Text>
    </Glass>
  );
}

/** Placeholder for a tab root whose section arrives in a later update. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <LargeTitle title={title} right={<ProfileButton />} bottomInset={110}>
      <ComingSoonCard />
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 20 },
  text: { fontFamily: 'Inter-Regular', fontSize: 16 },
});
