import { Pressable, StyleSheet } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import type { ApiError } from '../api/client';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { copy } from '../copy';

export function ErrorCard({ error, onRetry, message }: { error: ApiError | Error; onRetry: () => void; message?: string }) {
  const j = useJariya();
  return (
    <Glass style={styles.card}>
      <Text style={[styles.message, { color: j.ink }]}>{message ?? error.message}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={(event) => { event.stopPropagation(); onRetry(); }}
        style={[styles.button, { backgroundColor: j.buttonFill }]}
      >
        <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.retry}</Text>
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
