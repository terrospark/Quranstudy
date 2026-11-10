import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { LargeTitle } from './LargeTitle';
import { ProfileButton } from './ProfileButton';

/**
 * Placeholder for sections that arrive in a later update. A tab root by default;
 * with `top` (e.g. a Back row) it is a pushed screen and leaves the tab bar alone.
 */
export function ComingSoon({ title, top }: { title: string; top?: ReactNode }) {
  const j = useJariya();
  const pushed = top !== undefined;
  return (
    <LargeTitle
      title={title}
      top={top}
      right={pushed ? undefined : <ProfileButton />}
      tabBarScroll={!pushed}
      bottomInset={pushed ? 0 : 110}
    >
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
