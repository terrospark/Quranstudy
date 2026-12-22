import { familyText } from './familyText';
import { type Href } from 'expo-router';
import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';

interface Props {
  label: string;
  value: string;
  /** Opens this route (a sheet); without it the card is read-only. */
  href?: Href;
  /** What a screen reader says about what tapping does. Say "page" for a card that opens a whole screen. */
  hint?: string;
}

/** A tap-to-change setting: a small label over its current value, styled as a card. */
export function SettingCard({ label, value, href, hint = familyText('opensSheet') }: Props) {
  const j = useJariya();
  const frame = [styles.card, { backgroundColor: j.surface, borderColor: j.glassEdge }];
  const body = (
    <>
      <Text style={[styles.label, { color: j.soft }]}>{label}</Text>
      <Text style={[styles.value, { color: j.ink }]}>{value}</Text>
    </>
  );
  if (!href) {
    return (
      <View accessible accessibilityLabel={`${label}: ${value}`} style={frame}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={hint}
      onPress={() => router.push(href)}
      style={({ pressed }) => [...frame, pressed && { borderColor: j.accent }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minHeight: 72, padding: 12, gap: 2, borderRadius: 16, borderWidth: 1, justifyContent: 'center' },
  label: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16 },
  value: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 20 },
});
