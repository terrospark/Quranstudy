import { router } from '../../../navigation/router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { LargeTitle } from '../../../ui/LargeTitle';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { haptics } from '../../../haptics';
import { ensureNotificationPermission } from '../../../notifications/permission';
import { useAyahOfDay } from '../ayahOfDay';
import { dailyText } from '../dailyText';
import { NotificationPreview } from './NotificationPreview';
import { AyahTab, ShowTab, SoundTab, TabBar, WhenTab, type DailyTab } from './DailyTabs';
import { dailySummary } from './summary';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

/** Ayah of the day: switched on here (which is what asks iOS for notifications), previewed, and shaped. */
export function DailyAyahScreen() {
  const j = useJariya();
  const [tab, setTab] = useState<DailyTab>('when');
  const enabled = useAyahOfDay((s) => s.enabled);
  const setEnabled = useAyahOfDay((s) => s.setEnabled);
  const when = useAyahOfDay((s) => s.when);
  const prayer = useAyahOfDay((s) => s.prayer);
  const after = useAyahOfDay((s) => s.after);
  const time = useAyahOfDay((s) => s.time);
  const days = useAyahOfDay((s) => s.days);
  const onChange = async (next: boolean) => {
    void haptics.tick();
    if (next && !(await ensureNotificationPermission({ ask: true }))) return;
    setEnabled(next);
  };
  const summary = enabled ? dailySummary(true, { when, prayer, after, time, days }) : copy.ayahOfDayHint;
  return (
    <LargeTitle
      title={copy.ayahOfDayTitle}
      top={
        <Pressable accessibilityRole="button" accessibilityLabel={dailyText.back} onPress={leave} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ {dailyText.back}</Text>
        </Pressable>
      }
    >
      <View style={styles.stack}>
        <View style={[styles.switchRow, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
          <Text testID="daily-ayah-summary" style={[styles.summary, { color: j.soft }]}>{summary}</Text>
          <Switch
            testID="ayah-of-day-switch"
            accessibilityLabel={copy.ayahOfDayTitle}
            value={enabled}
            onValueChange={(next) => void onChange(next)}
            trackColor={{ true: j.accent, false: j.ringTrack }}
          />
        </View>
        <NotificationPreview />
        <TabBar value={tab} onChange={setTab} />
        {/* The choices stay usable while it is off, so it can be shaped before it is switched on. */}
        <View style={[styles.panel, !enabled && styles.dim]}>
          {tab === 'when' ? <WhenTab /> : tab === 'ayah' ? <AyahTab /> : tab === 'show' ? <ShowTab /> : <SoundTab />}
        </View>
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontFamily: font.uiMedium, fontSize: 17 },
  stack: { gap: 16, paddingBottom: 32 },
  switchRow: {
    marginHorizontal: 20, minHeight: 58, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  summary: { flex: 1, fontFamily: font.ui, fontSize: 15, lineHeight: 20 },
  panel: { gap: 12 },
  dim: { opacity: 0.6 },
});
