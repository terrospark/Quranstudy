import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useLanguageCode } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, scale } from '../../theme/type';
import { useHijri } from '../prayer/usePrayerData';
import { dateLine } from './dateLine';
import { StarRule } from './StarRule';

interface Props {
  date: Date;
  name?: string;
}

/** The top of Today: the date, Gregorian and Hijri, then the greeting as the screen's title, over a small gold star rule. */
export function TodayHeader({ date, name }: Props) {
  const j = useJariya();
  const locale = useLanguageCode();
  const hijri = useHijri();
  return (
    <View style={styles.root}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.date, { color: j.muted }]}>
        {dateLine(date, hijri?.formatted ?? null, locale)}
      </Text>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.greeting(name ?? '')}
      </Text>
      <StarRule />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4, paddingRight: 12 },
  date: { fontFamily: 'Inter-Medium', fontSize: scale.small, lineHeight: 20 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: scale.title, lineHeight: 34 },
});
