import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useReciters } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { currentReciter } from '../reader/reciterCatalog';
import { useMemorizeReciter } from './memorizeReciter';

export const MEMORIZE_RECITER_ROUTE = '/memorize/reciter';

/** The voice Memorize plays in, as a pill that opens the word-timed reciters. */
export function MemorizeReciterChip({ ink, fill, edge }: { ink?: string; fill?: string; edge?: string }) {
  const j = useJariya();
  const id = useMemorizeReciter((s) => s.id);
  const kind = useMemorizeReciter((s) => s.kind);
  const source = useMemorizeReciter((s) => s.source);
  const reciters = useReciters();
  const name = (reciters.data && currentReciter(reciters.data, id, kind, source)?.name) ?? copy.reciter;
  const color = ink ?? j.ink;
  return (
    <Pressable
      testID="memorize-reciter"
      accessibilityRole="button"
      accessibilityLabel={copy.memorizeReciterChip(name)}
      onPress={() => router.push(MEMORIZE_RECITER_ROUTE as never)}
      hitSlop={6}
      style={[styles.chip, { backgroundColor: fill ?? j.card, borderColor: edge ?? j.outline }]}
    >
      <Icon name="mic" color={color} size={16} />
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.name, { color }]}>
          {name}
        </Text>
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chev, { color }]}>
        ›
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'center',
    maxWidth: '100%',
  },
  text: { flexShrink: 1 },
  name: { fontFamily: 'Inter-Medium', fontSize: 14 },
  chev: { fontFamily: 'Inter-Regular', fontSize: 18, marginTop: -2 },
});
