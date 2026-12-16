import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../src/copy';
import { QuizSession } from '../../src/features/practice/QuizSession';
import { QuizSwift } from '../../src/features/practice/swift/QuizSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';
import { useJariya } from '../../src/theme/theme';
import type { QuizMode } from '../../src/api/vocab';

const MODES: readonly QuizMode[] = ['meaning', 'word', 'audio', 'review'];
const toInt = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : undefined);
const close = () => (router.canGoBack() ? router.back() : router.replace('/learn'));

function Nothing() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <Text style={[styles.text, { color: j.soft }]}>{copy.quizNothing}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={close}>
        <Text style={{ color: j.accent }}>{copy.readerClose}</Text>
      </Pressable>
    </View>
  );
}

export default function QuizRoute() {
  const params = useLocalSearchParams<{ mode?: string; count?: string; chapter?: string; from?: string; to?: string }>();
  const mode = MODES.find((m) => m === params.mode);
  if (!mode) return <Nothing />;
  const Screen = swiftUIScreens() ? QuizSwift : QuizSession;
  return (
    <Screen
      mode={mode}
      count={toInt(params.count) ?? 10}
      chapter={toInt(params.chapter)}
      from={toInt(params.from)}
      to={toInt(params.to)}
      onClose={close}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  text: { fontFamily: 'Inter-Regular', fontSize: 16 },
});
