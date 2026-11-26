import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import { copy } from '../copy';
import { useJariya } from '../theme/theme';
import { type as font } from '../theme/type';
import { Icon } from './icons';
import { type TipId, useTips } from '../state/tips';

const CONTENT: Record<TipId, string> = {
  get reader() { return copy.readerTip; },
  get tafsir() { return copy.tafsirTip; },
  get practice() { return copy.practiceTip; },
};

export function Tip({ id, hidden = false }: { id: TipId; hidden?: boolean }) {
  const j = useJariya();
  const seen = useTips((state) => state.seen.includes(id));
  const markSeen = useTips((state) => state.markSeen);
  if (seen || hidden) return null;
  return (
    <View style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]} testID={`tip-${id}`}>
      <Icon name="sparkle" color={j.goldText} size={18} />
      <Text style={[styles.text, { color: j.soft }]}>{CONTENT[id]}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.dismissTip}
        hitSlop={4}
        onPress={(event) => { event.stopPropagation(); markSeen(id); }}
        style={styles.close}
      >
        <Icon name="close" color={j.muted} size={16} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8 },
  text: { flex: 1, fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
