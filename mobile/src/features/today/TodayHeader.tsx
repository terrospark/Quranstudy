import { Pressable, StyleSheet, Text, View } from 'react-native';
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
  /** Set when /v1/me failed with nothing cached: a retry takes the place of the loading state. */
  onRetry?: () => void;
}

/** The time of day and the river's title; the profile button sits beside it in the title row. */
export function TodayHeader({ band, date, onRetry }: Props) {
  const j = useJariya();
  return (
    <View style={styles.root}>
      <Text style={[styles.band, { color: j.soft }]}>{`${BAND_LABEL[band]} · ${WEEKDAYS[date.getDay()]}`}</Text>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
        {copy.riverTitle[band]}
      </Text>
      {onRetry && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.retry}
          onPress={onRetry}
          style={[styles.retry, { borderColor: j.accent }]}
        >
          <Text maxFontSizeMultiplier={1.3} style={[styles.retryText, { color: j.ink }]}>
            {copy.retry}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4, paddingRight: 12 },
  band: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.3 },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 30, lineHeight: 36 },
  retry: {
    alignSelf: 'flex-start',
    minHeight: 44,
    minWidth: 44,
    marginTop: 4,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
  },
  retryText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
});
