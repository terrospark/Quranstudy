import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import type { DayBand } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { bandLine } from './bands';


interface Props {
  band: DayBand;
  date: Date;
}

/** The time of day and the river's title; the profile button sits beside it in the title row. */
export function TodayHeader({ band, date }: Props) {
  const j = useJariya();
  return (
    <View style={styles.root}>
      <Text style={[styles.band, { color: j.soft }]}>{bandLine(band, date)}</Text>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
        {copy.riverTitle[band]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4, paddingRight: 12 },
  band: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.3 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 30, lineHeight: 36 },
});
