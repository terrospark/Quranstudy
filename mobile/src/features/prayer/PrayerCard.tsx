import { router } from '../../navigation/router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useIsChildDevice } from '../../state/childDevice';
import { useSettingsClosed } from '../../state/childPhone';
import { useJariya } from '../../theme/theme';
import { type as typeTokens } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { mosquesText } from '../mosques/mosquesText';
import { usePrayerData } from './usePrayerData';
import { formatPrayerTime, prayerTimeParts, PRAYER_NAMES, type PrayerName } from './times';
import { prayerTileColours } from './colours';
import { usePrayerSettings } from './settings';
import { PrayerBackdrop } from './PrayerBackdrop';
import { todayText, nextPrayerTileLabel, prayerLabel, prayerNextLine, prayerSettingsLabel, prayerTileLabel } from '../today/todayText';

/**
 * Prayer times on Today, as the board draws them: the title and where the times are for, the Qibla
 * pill, and the five times in one row with the next prayer filled. The night times keep one quiet
 * line underneath, since nowhere else shows them.
 */
export function PrayerCard() {
  const j = useJariya();
  const child = useIsChildDevice();
  const settingsClosed = useSettingsClosed();
  // Five tiles on a phone under 350 wide leave no room for "Maghrib" at 12, and the web cannot shrink text to fit.
  const narrow = useWindowDimensions().width < 350;
  const prayer = usePrayerData();
  const settings = usePrayerSettings();
  const colours = prayerTileColours(settings.colours, j);
  const sunnah = prayer.sunnah;
  const nextTime = formatPrayerTime(prayer.nextPrayerTime);

  const night: [string, Date][] = sunnah
    ? [
        [todayText.prayerSunrise, sunnah.sunrise],
        [todayText.prayerMidnight, sunnah.middleOfTheNight],
        [todayText.prayerLastThird, sunnah.lastThirdOfTheNight],
      ]
    : [];

  const headingText = (
    <>
      <Text style={[styles.title, { color: j.ink }]}>{todayText.prayerTimesTitle}</Text>
      <Text style={[styles.sub, { color: j.muted }]}>{prayerNextLine(prayer.city, prayer.nextPrayer, nextTime)}</Text>
    </>
  );

  return (
    <Card testID="prayer-card" style={styles.card}>
      <PrayerBackdrop times={prayer.times} now={prayer.now} timeZone={prayer.location?.timeZone} accent={colours.accent} />
      <View style={styles.heading}>
        {settingsClosed ? (
          // A younger child's phone has no prayer settings to open, so the city line is just text.
          <View style={styles.headingText}>{headingText}</View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={prayerSettingsLabel(prayer.city)}
            onPress={() => router.navigate('/prayer-settings')}
            style={({ pressed }) => [styles.headingText, pressed && styles.pressed]}
          >
            {headingText}
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.qiblaLink}
          onPress={() => {
            void haptics.select();
            router.navigate('/prayer/qibla');
          }}
          style={({ pressed }) => [styles.qibla, { borderColor: colours.accent }, pressed && styles.pressed]}
        >
          <Icon name="map" color={colours.accent} size={18} />
          <Text style={[styles.qiblaText, { color: colours.accent }]}>{copy.qiblaLink}</Text>
        </Pressable>
      </View>

      <View style={styles.prayers}>
        {PRAYER_NAMES.map((name: PrayerName) => {
          const next = prayer.nextPrayer === name;
          const time = formatPrayerTime(prayer.times[name]);
          const { clock, period } = prayerTimeParts(prayer.times[name]);
          return (
            <View
              key={name}
              accessible
              accessibilityLabel={next ? nextPrayerTileLabel(name, time, prayer.countdown) : prayerTileLabel(prayerLabel(name), time)}
              // Only the next prayer is filled; the rest sit straight on the card.
              style={[styles.prayer, next && { backgroundColor: colours.activeTile }]}
            >
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.prayerName, { color: next ? colours.activeName : colours.name }, next && styles.activeText, narrow && styles.prayerNameNarrow]}>{prayerLabel(name)}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.time, { color: next ? colours.activeTime : colours.time }]}>
                {clock}
              </Text>
              {!!period && (
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.period, { color: next ? colours.activeName : colours.name }]}>{period}</Text>
              )}
            </View>
          );
        })}
      </View>

      {night.length ? (
        <View testID="prayer-sunnah-strip" style={styles.night}>
          {night.map(([label, time], i) => (
            // Label over time, so neither is cut short on a narrow phone.
            <View key={label} accessible accessibilityLabel={prayerTileLabel(label, formatPrayerTime(time))} style={[styles.nightItem, NIGHT_ALIGN[i]]}>
              <Text style={[styles.nightText, { color: j.muted }]}>{label}</Text>
              <Text style={[styles.nightText, styles.nightTime, { color: j.ink }]}>{formatPrayerTime(time)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {child ? null : (
        <Pressable
          testID="prayer-mosques"
          accessibilityRole="button"
          onPress={() => {
            void haptics.select();
            router.navigate('/prayer/mosques');
          }}
          style={({ pressed }) => [styles.mosques, { borderTopColor: j.cardBorder }, pressed && styles.pressed]}
        >
          <Text style={[styles.mosquesText, { color: j.ink }]}>{mosquesText.link}</Text>
          <Icon name="chevron" color={j.muted} size={18} />
        </Pressable>
      )}
    </Card>
  );
}

/** The three night times sit left, centre and right, under the first, third and fifth prayer. */
const NIGHT_ALIGN = [{ alignItems: 'flex-start' }, { alignItems: 'center' }, { alignItems: 'flex-end' }] as const;

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headingText: { flex: 1, minHeight: 44, justifyContent: 'center', gap: 2 },
  pressed: { opacity: 0.7 },
  // No fill, so the sun behind the card shows through late in the day; a thin ring keeps it a button.
  qibla: { minHeight: 44, minWidth: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth * 2, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  qiblaText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  title: { fontFamily: typeTokens.display, fontSize: 17, lineHeight: 22 },
  sub: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  prayers: { flexDirection: 'row', gap: 4 },
  prayer: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 14, paddingVertical: 7, gap: 3 },
  prayerName: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 15 },
  prayerNameNarrow: { fontSize: 11, letterSpacing: -0.2 },
  time: { fontFamily: 'Inter-SemiBold', fontSize: 15, fontVariant: ['tabular-nums'] },
  period: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 14, marginTop: -3 },
  activeText: { fontFamily: 'Inter-SemiBold' },
  mosques: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, marginBottom: -6 },
  mosquesText: { fontFamily: 'Inter-SemiBold', fontSize: 14, lineHeight: 20, flexShrink: 1 },
  night: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  nightItem: { flexShrink: 1 },
  nightText: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16 },
  nightTime: { fontFamily: 'Inter-SemiBold', fontVariant: ['tabular-nums'] },
});
