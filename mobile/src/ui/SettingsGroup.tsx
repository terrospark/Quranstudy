import { type Href } from 'expo-router';
import { router } from '../navigation/router';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import { RippleLoader } from './ripple/RippleLoader';
import { useJariya } from '../theme/theme';
import { type as font } from '../theme/type';
import { Card } from './primitives/Card';
import { SfSymbol } from './native/Symbol';
import { MAX_FONT_SCALE } from '../theme/type';
import { space, text } from '../theme/scale';

/** A titled paper card of rows with a short hairline between them. */
export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const j = useJariya();
  const rows = Children.toArray(children);
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.soft }]}>
        {title}
      </Text>
      <Card testID="settings-card" style={styles.card}>
        {rows.map((row, i) => (
          <View key={i}>
            {i > 0 && <View testID="settings-separator" style={[styles.separator, { backgroundColor: j.cardBorder }]} />}
            {row}
          </View>
        ))}
      </Card>
    </View>
  );
}

interface RowProps {
  icon: ReactNode;
  label: string;
  hint?: string;
  onPress?: () => void;
  href?: Href;
  trailing?: ReactNode;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  busy?: boolean;
}

export function SettingsRow({ icon, label, hint, onPress, href, trailing, tone = 'default', disabled, busy }: RowProps) {
  const j = useJariya();
  const action = onPress ?? (href !== undefined ? () => router.push(href) : undefined);
  const body = (
    <>
      <View style={styles.icon}>{icon}</View>
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: tone === 'danger' ? j.error : j.ink }]}>
          {label}
        </Text>
        {hint && (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.muted }]}>
            {hint}
          </Text>
        )}
      </View>
      {busy && <RippleLoader size={24} />}
      {trailing}
      {!trailing && action && (
        <View testID="settings-chevron">
          <SfSymbol name="chevron" color={j.ink} size={18} />
        </View>
      )}
    </>
  );
  if (!action) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled}
      onPress={action}
      style={styles.row}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  title: { fontFamily: font.uiMedium, fontSize: 13, marginHorizontal: 24 },
  card: { marginHorizontal: 20 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.lg + 24 + space.md },
  row: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 24, alignItems: 'center' },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: font.ui, fontSize: 17 },
  hint: { fontFamily: font.ui, ...text.subhead },
});
