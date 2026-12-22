import { errorText } from '../api/errorText';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AccessibleText as Text } from './AccessibleText';
import type { ApiError } from '../api/client';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { copy } from '../copy';
import { radius, size, space, text } from '../theme/scale';

/** The "no connection" mark from the States board: a wifi fan struck through. */
function OfflineMark({ color }: { color: string }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3 9c5-5 13-5 18 0M6.5 12.5c3.3-3 7.7-3 11 0M10 16c1.2-1 2.8-1 4 0" />
      <Path d="M4 4l16 16" />
    </Svg>
  );
}

export function ErrorCard({ error, onRetry, message }: { error: ApiError | Error; onRetry: () => void; message?: string }) {
  const j = useJariya();
  return (
    <Glass style={styles.card}>
      <View
        testID="error-card-mark"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.mark, { backgroundColor: j.goldFaint }]}
      >
        <OfflineMark color={j.ink} />
      </View>
      <Text style={[styles.message, { color: j.ink }]}>{message ?? errorText(error)}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.retry}
        onPress={(event) => { event.stopPropagation(); onRetry(); }}
        style={[styles.button, { backgroundColor: j.buttonFill }]}
      >
        <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.retry}</Text>
      </Pressable>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 24, paddingHorizontal: 20, gap: 16, marginHorizontal: 20, alignItems: 'center' },
  mark: { width: 56, height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  message: { fontFamily: 'Inter-Medium', ...text.body, textAlign: 'center' },
  button: {
    minHeight: 50,
    paddingHorizontal: space.xxl,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: size.body, textAlign: 'center' },
});
