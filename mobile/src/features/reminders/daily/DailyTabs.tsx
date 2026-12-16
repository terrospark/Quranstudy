import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Segmented } from '../../../ui/Segmented';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { haptics } from '../../../haptics';
import { useBookmarks } from '../../../state/bookmarks';
import { useUserHighlights } from '../../reader/userHighlights';
import { shiftTime } from '../prefs';
import {
  AYAH_OF_DAY_AFTER, AYAH_OF_DAY_OPENS, AYAH_OF_DAY_PRAYERS, AYAH_OF_DAY_SHOWS, AYAH_OF_DAY_SOURCES, AYAH_OF_DAY_TIME_STEP,
  savedAyahKeys, useAyahOfDay, type AyahOfDayOpens, type AyahOfDayShow, type AyahOfDaySound, type AyahOfDaySource, type AyahOfDayWhen,
} from '../ayahOfDay';
import { dailyText } from '../dailyText';
import { Chip, Group, Hairline, RadioRow, Row, SwitchRow } from './DailyParts';
import { daysText } from './summary';

export type DailyTab = 'when' | 'ayah' | 'show' | 'sound';
export const DAILY_TABS: readonly DailyTab[] = ['when', 'ayah', 'show', 'sound'];
const TAB_LABEL: Readonly<Record<DailyTab, string>> = {
  get when() { return dailyText.tabWhen; },
  get ayah() { return dailyText.tabAyah; },
  get show() { return dailyText.tabShow; },
  get sound() { return dailyText.tabSound; },
};

/** The four tabs in one row, as the board shows them. */
export function TabBar({ value, onChange }: { value: DailyTab; onChange: (tab: DailyTab) => void }) {
  const j = useJariya();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={dailyText.tabs} style={[styles.tabs, { backgroundColor: j.surface, borderColor: j.outline }]}>
      {DAILY_TABS.map((t) => {
        const on = t === value;
        return (
          <Pressable
            key={t}
            testID={`daily-ayah-tab-${t}`}
            accessibilityRole="tab"
            accessibilityLabel={TAB_LABEL[t]}
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) void haptics.select();
              onChange(t);
            }}
            style={[styles.tab, on && { backgroundColor: j.tabActive }]}
          >
            <Text numberOfLines={1} style={[styles.tabText, { color: on ? j.tabActiveInk : j.ink }]}>{TAB_LABEL[t]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function StepButton({ testID, label, glyph, onPress }: { testID: string; label: string; glyph: string; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.step, { backgroundColor: j.surface }]}>
      <Text style={[styles.stepGlyph, { color: j.accent }]}>{glyph}</Text>
    </Pressable>
  );
}

export function WhenTab() {
  const j = useJariya();
  const when = useAyahOfDay((s) => s.when);
  const prayer = useAyahOfDay((s) => s.prayer);
  const after = useAyahOfDay((s) => s.after);
  const time = useAyahOfDay((s) => s.time);
  const days = useAyahOfDay((s) => s.days);
  const setOptions = useAyahOfDay((s) => s.setOptions);
  const toggleDay = useAyahOfDay((s) => s.toggleDay);
  const step = (minutes: number) => {
    void haptics.tick();
    setOptions({ time: shiftTime(time, minutes) });
  };
  const whenOptions: { value: AyahOfDayWhen; label: string }[] = [
    { value: 'prayer', label: copy.ayahOfDayWhenPrayer },
    { value: 'time', label: dailyText.atTime },
  ];
  return (
    <Group testID="daily-ayah-when">
      <View style={styles.pad}>
        <Segmented label={dailyText.sendIt} options={whenOptions} value={when} onChange={(w) => setOptions({ when: w })} />
      </View>
      <Hairline />
      {when === 'prayer' ? (
        <>
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.ayahOfDayPrayer} style={[styles.chips, styles.pad]}>
            {AYAH_OF_DAY_PRAYERS.map((p) => (
              <Chip key={p} testID={`ayah-of-day-prayer-${p}`} role="radio" label={copy[`prayer${p}` as const]} selected={p === prayer} onPress={() => setOptions({ prayer: p })} />
            ))}
          </View>
          <Hairline />
          <Row label={copy.ayahOfDayAfter} hint={copy.reminderAfterPrayer(after, copy[`prayer${prayer}` as const])} />
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.ayahOfDayAfter} style={[styles.chips, styles.padBottom]}>
            {AYAH_OF_DAY_AFTER.map((m) => (
              <Chip
                key={m}
                testID={`ayah-of-day-after-${m}`}
                role="radio"
                label={m === 0 ? copy.ayahOfDayAtPrayer : copy.ayahOfDayMinutes(m)}
                selected={m === after}
                onPress={() => setOptions({ after: m })}
              />
            ))}
          </View>
        </>
      ) : (
        <Row label={dailyText.time} hint={dailyText.timeHint}>
          <View style={styles.stepper}>
            <StepButton testID="ayah-of-day-time-earlier" label={`${copy.ayahOfDayTitle}, ${copy.reminderEarlier}`} glyph="−" onPress={() => step(-AYAH_OF_DAY_TIME_STEP)} />
            <Text testID="ayah-of-day-time" style={[styles.time, { color: j.ink }]}>{time}</Text>
            <StepButton testID="ayah-of-day-time-later" label={`${copy.ayahOfDayTitle}, ${copy.reminderLater}`} glyph="+" onPress={() => step(AYAH_OF_DAY_TIME_STEP)} />
          </View>
        </Row>
      )}
      <Hairline />
      <Row label={copy.ayahOfDayDays} hint={daysText(days)} />
      <View style={[styles.chips, styles.padBottom]}>
        {days.map((on, d) => (
          <Chip key={d} testID={`ayah-of-day-day-${d}`} role="checkbox" label={copy.weekdayShort(d)} a11yLabel={dailyText.weekday[d]} selected={on} onPress={() => toggleDay(d)} />
        ))}
      </View>
    </Group>
  );
}

export function AyahTab() {
  const j = useJariya();
  const source = useAyahOfDay((s) => s.source);
  const shortOnly = useAyahOfDay((s) => s.shortOnly);
  const noRepeat = useAyahOfDay((s) => s.noRepeat);
  const setOptions = useAyahOfDay((s) => s.setOptions);
  const bookmarks = useBookmarks((s) => s.items);
  const highlighted = useUserHighlights((s) => s.ayahs);
  const nothingSaved = savedAyahKeys(bookmarks.map((b) => b.verseKey), highlighted).length === 0;
  const label: Record<AyahOfDaySource, [string, string]> = {
    reading: [copy.ayahOfDaySourceReading, dailyText.sourceReadingHint],
    saved: [copy.ayahOfDaySourceSaved, dailyText.sourceSavedHint],
    any: [copy.ayahOfDaySourceAny, dailyText.sourceAnyHint],
    reflection: [copy.ayahOfDaySourceReflection, dailyText.sourceReflectionHint],
  };
  return (
    <View style={styles.stack}>
      <Group testID="daily-ayah-source">
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.ayahOfDaySource}>
          {AYAH_OF_DAY_SOURCES.map((src, i) => (
            <View key={src}>
              {i > 0 ? <Hairline /> : null}
              <RadioRow testID={`ayah-of-day-source-${src}`} label={label[src][0]} hint={label[src][1]} selected={src === source} onPress={() => setOptions({ source: src })} />
            </View>
          ))}
        </View>
        {source === 'saved' && nothingSaved ? (
          <Text testID="ayah-of-day-source-empty" style={[styles.note, { color: j.muted }]}>{copy.ayahOfDaySourceSavedEmpty}</Text>
        ) : null}
      </Group>
      <Group>
        <SwitchRow testID="ayah-of-day-short" label={dailyText.shortOnly} hint={dailyText.shortOnlyHint} value={shortOnly} onChange={(v) => setOptions({ shortOnly: v })} />
        <Hairline />
        <SwitchRow testID="ayah-of-day-norepeat" label={dailyText.noRepeat} value={noRepeat} onChange={(v) => setOptions({ noRepeat: v })} />
      </Group>
    </View>
  );
}

export function ShowTab() {
  const j = useJariya();
  const show = useAyahOfDay((s) => s.show);
  const hideOnLock = useAyahOfDay((s) => s.hideOnLock);
  const showRef = useAyahOfDay((s) => s.showRef);
  const setOptions = useAyahOfDay((s) => s.setOptions);
  const label: Record<AyahOfDayShow, [string, string]> = {
    both: [dailyText.showBoth, dailyText.showBothHint],
    meaning: [dailyText.showMeaning, dailyText.showMeaningHint],
    arabic: [dailyText.showArabic, dailyText.showArabicHint],
  };
  return (
    <View style={styles.stack}>
      <Group testID="daily-ayah-show">
        <View accessibilityRole="radiogroup" accessibilityLabel={dailyText.tabShow}>
          {AYAH_OF_DAY_SHOWS.map((s, i) => (
            <View key={s}>
              {i > 0 ? <Hairline /> : null}
              <RadioRow testID={`ayah-of-day-show-${s}`} label={label[s][0]} hint={label[s][1]} selected={s === show} onPress={() => setOptions({ show: s })} />
            </View>
          ))}
        </View>
      </Group>
      <Group>
        {hideOnLock ? null : (
          <>
            <SwitchRow testID="ayah-of-day-ref" label={copy.ayahOfDayShowRef} value={showRef} onChange={(v) => setOptions({ showRef: v })} />
            <Hairline />
          </>
        )}
        <SwitchRow testID="ayah-of-day-hide" label={copy.ayahOfDayHide} hint={copy.ayahOfDayHideHint} value={hideOnLock} onChange={(v) => setOptions({ hideOnLock: v })} />
        <Hairline />
        <Row label={dailyText.translation}>
          <Text style={[styles.value, { color: j.muted }]}>{dailyText.sameAsReader}</Text>
        </Row>
      </Group>
    </View>
  );
}

export function SoundTab() {
  const sound = useAyahOfDay((s) => s.sound);
  const opens = useAyahOfDay((s) => s.opens);
  const setOptions = useAyahOfDay((s) => s.setOptions);
  const sounds: { value: AyahOfDaySound; label: string }[] = [
    { value: 'soft', label: dailyText.soundSoft },
    { value: 'silent', label: dailyText.soundSilent },
  ];
  const label: Record<AyahOfDayOpens, string> = { reader: dailyText.opensReader, words: dailyText.opensWords, tafsir: dailyText.opensTafsir };
  return (
    <View style={styles.stack}>
      <Group testID="daily-ayah-sound">
        <View style={styles.pad}>
          <Segmented label={dailyText.sound} options={sounds} value={sound} onChange={(v) => setOptions({ sound: v })} />
        </View>
      </Group>
      <Group>
        <Row label={dailyText.opens} />
        <View accessibilityRole="radiogroup" accessibilityLabel={dailyText.opens}>
          {AYAH_OF_DAY_OPENS.map((o) => (
            <View key={o}>
              <Hairline />
              <RadioRow testID={`ayah-of-day-opens-${o}`} label={label[o]} selected={o === opens} onPress={() => setOptions({ opens: o })} />
            </View>
          ))}
        </View>
      </Group>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { marginHorizontal: 20, flexDirection: 'row', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 3, gap: 2 },
  tab: { flex: 1, minHeight: 44, borderRadius: 19, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tabText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  stack: { gap: 12 },
  pad: { paddingHorizontal: 16, paddingVertical: 12 },
  padBottom: { paddingHorizontal: 16, paddingBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { minWidth: 44, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stepGlyph: { fontFamily: font.uiMedium, fontSize: 22 },
  time: { fontFamily: font.uiSemiBold, fontSize: 18, minWidth: 60, textAlign: 'center' },
  value: { fontFamily: font.ui, fontSize: 15 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingBottom: 12 },
});
