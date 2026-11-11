import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type IconName } from '../icons';
import { SfSymbol } from '../native/Symbol';
import { type as font } from '../../theme/type';
import { useJariya } from '../../theme/theme';

type Props = {
  icon: IconName;
  label: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  last?: boolean;
};

export function Row({ icon, label, subtitle, onPress, trailing, last }: Props) {
  const j = useJariya();
  const body = (
    <>
      <View testID="row-icon" style={styles.icon}>
        <SfSymbol name={icon} color={j.goldText} size={24} />
      </View>
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={1.3} style={[styles.label, { color: j.ink }]}>
          {label}
        </Text>
        {subtitle ? (
          <Text maxFontSizeMultiplier={1.3} style={[styles.sub, { color: j.muted }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {onPress && !trailing ? (
        <View testID="row-chevron">
          <SfSymbol name="chevron" color={j.gold} size={18} />
        </View>
      ) : null}
      {!last && <View testID="row-divider" style={[styles.divider, { backgroundColor: j.cardBorder }]} />}
    </>
  );
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={subtitle ? `${label}, ${subtitle}` : label} onPress={onPress} style={styles.row}>
        {body}
      </Pressable>
    );
  }
  return <View style={styles.row}>{body}</View>;
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 14,
  },
  icon: { width: 24, alignItems: 'center' },
  text: { flex: 1 },
  label: { fontFamily: font.ui, fontSize: 17 },
  sub: { fontFamily: font.ui, fontSize: 14, marginTop: 2 },
  divider: { position: 'absolute', left: 54, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
});
