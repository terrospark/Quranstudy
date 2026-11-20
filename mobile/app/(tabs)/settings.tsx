import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { flags } from '../../src/config/flags';
import { useActiveLearnerId } from '../../src/api/queries';
import { useReadingStats } from '../../src/api/reading';
import { TOTAL_AYAT } from '../../src/api/types';
import { formatCompact, formatPercent } from '../../src/format';
import { copy } from '../../src/copy';
import { APPEARANCES, FAMILIES } from '../../src/features/settings/options';
import { shareJariya } from '../../src/features/settings/share';
import { useThemeSettings } from '../../src/theme/settings';
import { useJariya } from '../../src/theme/theme';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { SegmentedControl } from '../../src/ui/native/SegmentedControl';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { Card } from '../../src/ui/primitives/Card';
import { Column } from '../../src/ui/primitives/Column';
import { Row } from '../../src/ui/primitives/Row';
import { SettingsSwift } from '../../src/screens/settings/SettingsSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';
import { useTips } from '../../src/state/tips';
import { SectionLabel } from '../../src/ui/primitives/EditorialText';
import { PrayerSettingsPanel } from '../../src/features/settings/PrayerSettings';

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

/** A segmented control under its row, with the row's divider moved below the control. */
function Control({ children }: { children: ReactNode }) {
  const j = useJariya();
  return (
    <View>
      <View style={styles.control}>{children}</View>
      <View style={[styles.divider, { backgroundColor: j.cardBorder }]} />
    </View>
  );
}

export function SettingsNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const activeId = useActiveLearnerId();
  const stats = useReadingStats(activeId);
  const { family, appearance, reduceGlass, haptics, setFamily, setAppearance, setReduceGlass, setHaptics } = useThemeSettings();
  const appVersion = Constants.expoConfig?.version ?? '—';
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  const [showFlags, setShowFlags] = useState(false);

  return (
    <LargeTitle title={copy.settingsTitle} bottomInset={contentInset}>
      <Column wide style={styles.stack}>
        {flags.prayer && <PrayerSettingsPanel />}
        <Section title={copy.settingsReading}>
          <Row icon="book" label={copy.settingsReader} subtitle={copy.settingsReaderHint} onPress={() => router.push('/reader/settings')} />
          <Row
            icon="target"
            label={copy.settingsDailyGoal}
            onPress={activeId ? () => router.push({ pathname: '/family/daily-goal', params: { id: activeId } }) : undefined}
          />
          <Row
            icon="star"
            label={copy.settingsCounter}
            subtitle={stats.data ? `${formatCompact(stats.data.points ?? 0)}${copy.pointsSuffix}` : undefined}
            onPress={() => router.navigate('/read')}
          />
          <Row
            icon="check"
            label={copy.settingsCompletion}
            subtitle={stats.data ? `${formatPercent(stats.data.ayatRead, TOTAL_AYAT)} · ${copy.ofAyat(stats.data.ayatRead, TOTAL_AYAT)}` : undefined}
            onPress={() => router.navigate('/read')}
          />
          <Row icon="language" label={copy.settingsLanguage} subtitle={copy.settingsLanguageValue(locale)} last />
        </Section>

        <Section title={copy.settingsAppearance}>
          <Row icon="palette" label={copy.settingsTheme} last />
          <Control>
            <SegmentedControl label={copy.settingsTheme} hideLabel options={FAMILIES} value={family} onChange={setFamily} />
          </Control>
          <Row icon="mode" label={copy.settingsMode} last />
          <Control>
            <SegmentedControl label={copy.settingsMode} hideLabel options={APPEARANCES} value={appearance} onChange={setAppearance} />
          </Control>
          <Row
            icon="sparkle"
            label={copy.settingsHaptics}
            subtitle={copy.settingsHapticsHint}
            trailing={
              <Switch
                accessibilityLabel={copy.settingsHaptics}
                value={haptics}
                onValueChange={setHaptics}
                trackColor={{ true: j.accent, false: j.ringTrack }}
              />
            }
          />
          <Row icon="gear" label={copy.settingsResetTips} subtitle={copy.settingsResetTipsHint} onPress={() => useTips.getState().reset()} />
          <Row
            icon="glass"
            label={copy.settingsReduceGlass}
            subtitle={copy.settingsReduceGlassHint}
            last
            trailing={
              <Switch
                accessibilityLabel={copy.settingsReduceGlass}
                value={reduceGlass}
                onValueChange={setReduceGlass}
                trackColor={{ true: j.accent, false: j.ringTrack }}
              />
            }
          />
        </Section>

        <Section title={copy.settingsCommunity}>
          <Row icon="share" label={copy.settingsShare} onPress={() => void shareJariya()} last />
        </Section>

        <Section title={copy.settingsAboutGroup}>
          <Row
            icon="info"
            label={copy.settingsAppVersion}
            subtitle={copy.settingsAppVersionValue(appVersion)}
            onLongPress={() => setShowFlags((v) => !v)}
          />
          <Row icon="sparkle" label={copy.settingsWhatsNew} onPress={() => router.push('/account/whats-new')} />
          <Row icon="lock" label={copy.settingsPrivacy} onPress={() => router.push('/account/privacy')} />
          <Row icon="info" label={copy.settingsAcknowledgements} onPress={() => router.push('/account/about')} last />
        </Section>

        {showFlags && (
          <Section title="Experimental Flags">
            {Object.entries(flags).map(([key, val], idx, arr) => (
              <Row
                key={key}
                icon="gear"
                label={key}
                subtitle={String(val)}
                last={idx === arr.length - 1}
              />
            ))}
          </Section>
        )}

        <Section title={copy.settingsProfileGroup}>
          <Row icon="person" label={copy.settingsProfile} subtitle={copy.settingsProfileHint} onPress={() => router.push('/account/profile')} last={!flags.family} />
          {flags.family && <Row icon="profiles" label={copy.settingsFamily} onPress={() => router.navigate('/family')} last />}
        </Section>
      </Column>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 4 },
  section: { gap: 8 },
  sectionTitle: { marginHorizontal: 8 },
  control: { paddingHorizontal: 16, paddingBottom: 14 },
  divider: { marginLeft: 54, height: StyleSheet.hairlineWidth },
});
