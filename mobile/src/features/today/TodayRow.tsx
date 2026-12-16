import { Pressable, StyleSheet, View } from 'react-native';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon, type IconName } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { type as typeTokens } from '../../theme/type';
import { NICHE } from './niche';

type Props = {
  testID: string;
  icon: IconName;
  /** Gold for the course and reviews; tint for reading. */
  tone: 'gold' | 'tint';
  subtitle: string;
  title: string;
  label: string;
  onPress: () => void;
};

/** A Today row: the icon in an arched niche (see `NICHE`), a small line above a heading, a chevron. */
export function TodayRow({ testID, icon, tone, subtitle, title, label, onPress }: Props) {
  const j = useJariya();
  const gold = tone === 'gold';
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.pad, pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View testID="today-row-niche" style={[styles.square, { backgroundColor: gold ? j.goldFaint : j.tintFill }]}>
          <Icon name={icon} color={gold ? j.tealInk : j.tintInk} size={24} />
        </View>
        <View style={styles.texts}>
          <Text style={[styles.subtitle, { color: j.muted }]}>{subtitle}</Text>
          <Text style={[styles.title, { color: j.ink }]}>{title}</Text>
        </View>
        <Icon name="chevron" color={j.muted} size={20} />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  pressed: { opacity: 0.78 },
  card: { padding: 16, gap: 14, flexDirection: 'row', alignItems: 'center' },
  // The arched niche (see `NICHE`).
  square: {
    width: NICHE.width,
    height: NICHE.height,
    borderTopLeftRadius: NICHE.top,
    borderTopRightRadius: NICHE.top,
    borderBottomLeftRadius: NICHE.foot,
    borderBottomRightRadius: NICHE.foot,
    paddingTop: NICHE.drop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, gap: 2 },
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  title: { fontFamily: typeTokens.display, fontSize: 17, lineHeight: 21 },
});
