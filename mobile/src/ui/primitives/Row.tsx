import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import { copy } from '../../copy';
import { type IconName } from '../icons';
import { SfSymbol } from '../native/Symbol';
import { type as font } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

type Props = {
  icon: IconName;
  label: string;
  subtitle?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  trailing?: ReactNode;
  last?: boolean;
  /**
   * The feature is not built yet: the row is listed where the reference lists it, in muted
   * text with "Coming soon" under it, not pressable and with no chevron.
   */
  comingSoon?: boolean;
};

export function Row({ icon, label, subtitle, onPress, onLongPress, trailing, last, comingSoon }: Props) {
  const j = useJariya();
  const ink = comingSoon ? j.muted : j.ink;
  // A coming-soon row keeps its subtitle ("System: English · Coming soon").
  const sub = comingSoon ? (subtitle ? `${subtitle} · ${copy.comingSoon}` : copy.comingSoon) : subtitle;
  const action = comingSoon ? undefined : (onPress ?? onLongPress);
  const body = (
    <>
      <View testID="row-icon" style={styles.icon}>
        <SfSymbol name={icon} color={comingSoon ? j.muted : j.ink} size={24} />
      </View>
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: ink }]}>
          {label}
        </Text>
        {sub ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: j.muted }]}>
            {sub}
          </Text>
        ) : null}
      </View>
      {trailing}
      {action && !trailing ? (
        <View testID="row-chevron">
          <SfSymbol name="chevron" color={j.gold} size={18} />
        </View>
      ) : null}
      {!last && <View testID="row-divider" style={[styles.divider, { backgroundColor: j.cardBorder }]} />}
    </>
  );
  const a11yLabel = sub ? `${label}, ${sub}` : label;
  if (action) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        onPress={onPress}
        onLongPress={onLongPress}
        style={styles.row}
      >
        {body}
      </Pressable>
    );
  }
  if (comingSoon) {
    return (
      <View accessible accessibilityLabel={a11yLabel} style={styles.row}>
        {body}
      </View>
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
