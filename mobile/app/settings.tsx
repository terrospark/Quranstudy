import { router } from 'expo-router';
import Constants from 'expo-constants';
import type { ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { type as font } from '../src/theme/type';
import { useActiveLearnerId } from '../src/api/queries';
import { useReadingStats } from '../src/api/reading';
import { TOTAL_AYAT } from '../src/api/types';
import { formatCompact, formatPercent } from '../src/format';
import { useLanguageName } from '../src/i18n/store';
import { copy } from '../src/copy';

import { shareJariya } from '../src/features/settings/share';
import { useJariya } from '../src/theme/theme';
import { LargeTitle } from '../src/ui/LargeTitle';
import { Card } from '../src/ui/primitives/Card';
import { Column } from '../src/ui/primitives/Column';
import { Row } from '../src/ui/primitives/Row';
import { SettingsSwift } from '../src/screens/settings/SettingsSwift';
import { swiftUIScreens } from '../src/ui/swift/available';
import { useTips } from '../src/state/tips';
import { SectionLabel } from '../src/ui/primitives/EditorialText';
import { GuestAccountCard } from '../src/features/guest/GuestCards';
import { useIsGuest } from '../src/state/auth';
import { PrayerSettingsPanel } from '../src/features/settings/PrayerSettings';
import { ReminderSettingsPanel } from '../src/features/settings/ReminderSettings';
import { LookPreviewCard } from '../src/features/settings/LookPreviewCard';
import { APPEARANCES } from '../src/features/settings/options';
import { type SettingsSection, settingsSections, useReciterName, useSettingsFilter } from '../src/features/settings/sections';
import { useReaderSettings } from '../src/features/reader/readerSettings';
import { useThemeSettings } from '../src/theme/settings';
import { withAlpha } from '../src/theme/contrast';
import { haptics } from '../src/haptics';

// A stack screen above the tabs, opened from the profile button.
const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Settings() {
  return swiftUIScreens() ? <SettingsSwift /> : <SettingsNative />;
}

/** A section title over one card of rows. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionLabel style={styles.sectionTitle}>
        {title}
      </SectionLabel>
      <Card>{children}</Card>
    </View>
  );
}

/** One row of pills that narrows Settings to a single part; "All" shows everything. */
function Filter({ value, onChange }: { value: SettingsSection; onChange: (v: SettingsSection) => void }) {
  const j = useJariya();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={copy.settingsFilter}
      contentContainerStyle={styles.filter}
    >
      {settingsSections().map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={`settings-filter-${o.value}`}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.pill, { backgroundColor: on ? j.buttonFill : withAlpha(j.accent, 0.1) }]}
          >
            <Text accessible={false} style={[styles.pillText, { color: on ? j.buttonInk : j.ink }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** The look as it is now, with light or dark one tap away; the rest lives in Customise. */
function LookCard() {
  const j = useJariya();
  const appearance = useThemeSettings((s) => s.appearance);
  return (
    <View style={styles.look}>
      <LookPreviewCard />
      <Text style={[styles.lookLabel, { color: j.ink }]}>{copy.settingsLookNow}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={copy.settingsLookNow} style={styles.modes}>
        {APPEARANCES.map((o) => {
          const on = o.value === appearance;
          return (
            <Pressable
              key={o.value}
              testID={`settings-look-${o.value}`}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                void haptics.select();
                useThemeSettings.getState().setAppearance(o.value);
              }}
              style={[styles.mode, { backgroundColor: on ? withAlpha(j.accent, 0.16) : 'transparent', borderColor: on ? j.accent : j.cardBorder }]}
            >
              <Text accessible={false} style={[styles.pillText, { color: on ? j.accent : j.ink }]}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.lookHint, { color: j.muted }]}>{copy.settingsLookHint}</Text>
    </View>
  );
}

export function SettingsNative() {
  const j = useJariya();
  const guest = useIsGuest();
  const activeId = useActiveLearnerId();
  const stats = useReadingStats(activeId);
  const appVersion = Constants.expoConfig?.version ?? '—';
  const languageName = useLanguageName();
  const { filter, choose, shows } = useSettingsFilter();
  const reciterName = useReciterName();
  const dim = useReaderSettings((s) => s.dimWhilePlaying);

  return (
    <LargeTitle
      title={copy.settingsTitle}
      top={
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ Back</Text>
        </Pressable>
      }
    >
      <Column wide style={styles.stack}>
        <Filter value={filter} onChange={choose} />

        {shows('look') ? (
          <Section title={copy.settingsAppearance}>
            <LookCard />
            <Row icon="palette" label={copy.customizeTitle} subtitle={copy.customizeHint} onPress={() => router.push('/customize')} />
            <Row icon="gear" label={copy.settingsResetTips} subtitle={copy.settingsResetTipsHint} onPress={() => useTips.getState().reset()} last />
          </Section>
        ) : null}

        {!shows('family') ? null : guest ? (
          <GuestAccountCard />
        ) : (
          <Section title={copy.settingsProfileGroup}>
            <Row icon="person" label={copy.settingsProfile} subtitle={copy.settingsProfileHint} onPress={() => router.push('/account/profile')} />
            <Row icon="profiles" label={copy.settingsFamily} onPress={() => router.navigate('/family')} last />
          </Section>
        )}

        {shows('reading') ? (
          <Section title={copy.settingsReading}>
            <Row icon="book" label={copy.settingsReader} subtitle={copy.settingsReaderHint} onPress={() => router.push('/reader/settings')} />
            {guest ? null : (
              <Row
                icon="target"
                label={copy.settingsDailyGoal}
                onPress={activeId ? () => router.push({ pathname: '/family/daily-goal', params: { id: activeId } }) : undefined}
              />
            )}
            <Row
              icon="star"
              label={copy.settingsCounter}
              subtitle={stats.data ? `${formatCompact(stats.data.ayatRead)}${copy.ayatSuffix}` : undefined}
              onPress={() => router.navigate('/read')}
            />
            <Row
              icon="check"
              label={copy.settingsCompletion}
              subtitle={stats.data ? `${formatPercent(stats.data.ayatRead, TOTAL_AYAT)} · ${copy.ofAyat(stats.data.ayatRead, TOTAL_AYAT)}` : undefined}
              onPress={() => router.navigate('/read')}
            />
            <Row icon="language" label={copy.settingsLanguage} subtitle={languageName} onPress={() => router.push('/language?from=settings')} last />
          </Section>
        ) : null}

        {shows('listening') ? (
          <Section title={copy.settingsListening}>
            <Row icon="sound" label={copy.reciter} subtitle={reciterName ?? copy.settingsReciterHint} onPress={() => router.push('/reader/reciter')} />
            <Row
              icon="mode"
              label={copy.dimWhilePlaying}
              trailing={
                <Switch
                  testID="settings-dim"
                  accessibilityLabel={copy.dimWhilePlaying}
                  value={dim}
                  onValueChange={(on) => useReaderSettings.getState().setDimWhilePlaying(on)}
                  trackColor={{ true: j.accent }}
                />
              }
              last
            />
          </Section>
        ) : null}

        {shows('reminders') ? (
          <>
            <ReminderSettingsPanel />
            <PrayerSettingsPanel />
          </>
        ) : null}

        {shows('about') ? (
          <>
            <Section title={copy.settingsCommunity}>
              <Row icon="share" label={copy.settingsShare} onPress={() => void shareJariya()} />
              <Row
                icon="heart"
                label={copy.settingsDonate}
                subtitle={copy.settingsDonateHint}
                onPress={() => void Linking.openURL('https://alameenfoundation.org/#waqf')}
                last
              />
            </Section>

            <Section title={copy.settingsAboutGroup}>
              <Row icon="info" label={copy.settingsAppVersion} subtitle={copy.settingsAppVersionValue(appVersion)} />
              <Row icon="sparkle" label={copy.settingsWhatsNew} onPress={() => router.push('/account/whats-new')} />
              <Row icon="lock" label={copy.settingsPrivacy} onPress={() => router.push('/account/privacy')} />
              <Row icon="info" label={copy.settingsAcknowledgements} onPress={() => router.push('/account/about')} last />
            </Section>
          </>
        ) : null}
      </Column>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontFamily: font.uiSemiBold, fontSize: 16 },
  stack: { gap: 16, paddingTop: 4 },
  filter: { gap: 8, paddingHorizontal: 2, paddingVertical: 2 },
  pill: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center' },
  pillText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  look: { padding: 12, gap: 10 },
  lookLabel: { fontFamily: font.uiSemiBold, fontSize: 15, marginTop: 2 },
  modes: { flexDirection: 'row', gap: 8 },
  mode: { flex: 1, minHeight: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  lookHint: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  section: { gap: 8 },
  sectionTitle: { marginHorizontal: 8 },
  control: { paddingHorizontal: 16, paddingBottom: 14 },
  divider: { marginLeft: 54, height: StyleSheet.hairlineWidth },
});
