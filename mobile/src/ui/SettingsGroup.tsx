import { router, type Href } from 'expo-router';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RippleLoader } from './ripple/RippleLoader';
import { useJariya } from '../theme/theme';
import { Glass } from './Glass';
import { SfSymbol } from './native/Symbol';

/** A titled card of rows with a hairline between them. */
export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const j = useJariya();
  const rows = Children.toArray(children);
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.soft }]}>
        {title}
      </Text>
      <Glass kind="card" style={styles.card}>
        {rows.map((row, i) => (
          <View key={i}>
            {i > 0 && <View testID="settings-separator" style={[styles.separator, { backgroundColor: j.glassEdge }]} />}
            {row}
          </View>
        ))}
      </Glass>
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
        <Text style={[styles.label, { color: tone === 'danger' ? j.error : j.ink }]}>{label}</Text>
        {hint && <Text style={[styles.hint, { color: j.soft }]}>{hint}</Text>}
      </View>
      {busy && <RippleLoader size={24} />}
      {trailing}
      {!trailing && action && (
        <View testID="settings-chevron">
          <SfSymbol name="chevron" color={j.soft} size={20} />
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
  title: { fontFamily: 'Inter-Medium', fontSize: 14, marginHorizontal: 24 },
  card: { marginHorizontal: 20, paddingHorizontal: 16 },
  separator: { height: StyleSheet.hairlineWidth },
  row: { minHeight: 52, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 20, alignItems: 'center' },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: 'Inter-Medium', fontSize: 16 },
  hint: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});
