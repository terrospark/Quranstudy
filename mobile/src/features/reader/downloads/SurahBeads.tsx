import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useJariya } from '../../../theme/theme';
import type { Bead } from './downloadState';

const PER_ROW = 19; // 6 rows of 19 make the 114 surahs

/**
 * The reciter's whole Quran as a string of beads, one per surah: filled when it's on the phone, gold
 * while it comes down, ringed while queued, a square ring where one failed. Read as one line by screen readers (`label`).
 */
export const SurahBeads = memo(function SurahBeads({ beads, label }: { beads: readonly Bead[]; label: string }) {
  const j = useJariya();
  const rows = Array.from({ length: Math.ceil(beads.length / PER_ROW) }, (_, r) => beads.slice(r * PER_ROW, r * PER_ROW + PER_ROW));
  const look = (b: Bead) => {
    switch (b) {
      case 'saved':
        return { backgroundColor: j.accent };
      case 'active':
        return { backgroundColor: j.gold, transform: [{ scale: 1.35 }] };
      case 'queued':
        return { borderWidth: 1.5, borderColor: j.accent };
      case 'failed':
        return { borderWidth: 1.5, borderColor: j.error, borderRadius: 1.5 };
      default:
        return { backgroundColor: j.ringTrack };
    }
  };
  return (
    <View testID="downloads-map" accessible accessibilityRole="image" accessibilityLabel={label} style={styles.map}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((b, i) => (
            <View key={i} testID={`downloads-bead-${r * PER_ROW + i + 1}`} style={[styles.bead, look(b)]} />
          ))}
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  map: { gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  bead: { width: 8, height: 8, borderRadius: 4 },
});
