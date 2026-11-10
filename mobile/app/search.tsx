import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { copy } from '../src/copy';
import { useJariya } from '../src/theme/theme';
import { ComingSoon } from '../src/ui/ComingSoon';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/** Opened from the search pill; search itself arrives in a later update. */
export default function Search() {
  const j = useJariya();
  return (
    <ComingSoon
      title={copy.search}
      top={
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ Back</Text>
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
