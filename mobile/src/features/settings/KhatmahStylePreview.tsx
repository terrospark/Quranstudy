import { StyleSheet, View } from 'react-native';
import { KhatmahRingSvg } from '../progress/KhatmahRingSvg';
import { useRingColors } from '../progress/KhatmahRing';
import { KhatmahStrand } from '../progress/KhatmahStrand';
import type { KhatmahStyle } from './studyPrefs';

/** A sample journey for the preview: the first nine juz read, the tenth half way. */
export const SAMPLE_JUZ: readonly number[] = Array.from({ length: 30 }, (_, i) => (i < 9 ? 1 : i === 9 ? 0.5 : 0));

/** How the chosen khatmah style looks, drawn from a sample journey so it reads the same for everyone. */
export function KhatmahStylePreview({ style }: { style: KhatmahStyle }) {
  const colors = useRingColors();
  return (
    <View testID="khatmah-style-preview" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.wrap}>
      {style === 'ring' ? (
        <KhatmahRingSvg juz={SAMPLE_JUZ as number[]} size={64} colors={colors} title="9" caption="" label="" />
      ) : (
        <KhatmahStrand juz={SAMPLE_JUZ} variant={style} colors={colors} label="" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', minHeight: 64, paddingVertical: 6 },
});
