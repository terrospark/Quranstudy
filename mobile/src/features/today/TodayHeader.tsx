import { StyleSheet, Text, View } from 'react-native';
import { copy } from '../../copy';
import type { DayBand } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';

const BAND_LABEL: Record<DayBand, string> = {
  afterFajr: 'After Fajr',
  midday: 'Midday',
  maghrib: 'After Maghrib',
  night: 'After Isha',
};
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface Props {
  band: DayBand;
  date: Date;
}

/** The time of day and the river's title; the profile button sits beside it in the title row. */
export function TodayHeader({ band, date }: Props) {
  const j = useJariya();
  return (
    <View style={styles.root}>
      <Text style={[styles.band, { color: j.soft }]}>{`${BAND_LABEL[band]} · ${WEEKDAYS[date.getDay()]}`}</Text>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
        {copy.riverTitle[band]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4, paddingRight: 12 },
  band: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.3 },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 30, lineHeight: 36 },
});
