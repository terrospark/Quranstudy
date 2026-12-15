import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import { useJariya } from '../theme/theme';
import { Icon, type IconName } from './icons';
import { type as font } from '../theme/type';
import { radius, space, text } from '../theme/scale';

interface Props {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: IconName;
}

/** A concise, actionable explanation for a list with nothing to show. */
export function EmptyState({ title, message, actionLabel, onAction, icon = 'sparkle' }: Props) {
  const j = useJariya();
  return (
    <View style={styles.card} testID="empty-state">
      <Icon name={icon} color={j.goldText} size={24} />
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{title}</Text>
      <Text style={[styles.message, { color: j.soft }]}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={[styles.button, { backgroundColor: j.buttonFill }]}>
          <Text style={[styles.buttonText, { color: j.buttonInk }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'flex-start', gap: space.md, padding: space.xl },
  title: { fontFamily: font.uiMedium, ...text.body },
  message: { fontFamily: font.ui, ...text.subhead },
  button: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: 20, marginTop: 4 },
  buttonText: { fontFamily: font.uiMedium, fontSize: 15 },
});
