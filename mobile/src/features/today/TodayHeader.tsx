import { StyleSheet, Text, View } from 'react-native';
import type { DayBand } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { Shimmer } from '../../ui/Shimmer';

const BAND_LABEL: Record<DayBand, string> = {
  afterFajr: 'After Fajr',
  midday: 'Midday',
  maghrib: 'After Maghrib',
  night: 'Night',
};

/** The time of day over the learner's name; the profile button sits beside it in the title row. */
export function TodayHeader({ band, name }: { band: DayBand; name: string | null }) {
  const j = useJariya();
  return (
    <View style={styles.root}>
      <Text style={[styles.band, { color: j.soft }]}>{BAND_LABEL[band]}</Text>
      {name ? (
        <Text accessibilityRole="header" style={[styles.name, { color: j.ink }]}>
          {name}
        </Text>
      ) : (
        <Shimmer width={160} height={30} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4, paddingRight: 12 },
  band: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  name: { fontFamily: 'Sora-SemiBold', fontSize: 28 },
});
