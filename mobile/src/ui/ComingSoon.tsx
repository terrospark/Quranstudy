import { StyleSheet, Text } from 'react-native';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { LargeTitle } from './LargeTitle';
import { ProfileButton } from './ProfileButton';

/** Placeholder tab root for sections that arrive in a later update. */
export function ComingSoon({ title }: { title: string }) {
  const j = useJariya();
  return (
    <LargeTitle title={title} right={<ProfileButton />} bottomInset={110}>
      <Glass style={styles.card}>
        <Text style={[styles.text, { color: j.soft }]}>Coming in the next update</Text>
      </Glass>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 20 },
  text: { fontFamily: 'Inter-Regular', fontSize: 16 },
});
