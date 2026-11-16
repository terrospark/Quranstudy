import { Pressable, StyleSheet } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import type { ApiError } from '../api/client';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';

export function ErrorCard({ error, onRetry }: { error: ApiError | Error; onRetry: () => void }) {
  const j = useJariya();
  return (
    <Glass style={styles.card}>
      <Text style={[styles.message, { color: j.ink }]}>{error.message}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={[styles.button, { backgroundColor: j.buttonFill }]}
      >
        <Text style={[styles.buttonText, { color: j.buttonInk }]}>Try again</Text>
      </Pressable>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 14, marginHorizontal: 20 },
  message: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  button: {
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
});
