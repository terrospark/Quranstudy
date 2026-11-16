import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useActiveLearnerId } from '../../src/api/queries';
import { useReadingStats } from '../../src/api/reading';
import { TOTAL_AYAT } from '../../src/api/types';
import { formatCompact, formatPercent } from '../../src/format';
import { copy } from '../../src/copy';
import { ShareBanner } from '../../src/features/settings/ShareBanner';
import { APPEARANCES, FAMILIES } from '../../src/features/settings/options';
import { shareJariya } from '../../src/features/settings/share';
import { useThemeSettings } from '../../src/theme/settings';
import { useJariya } from '../../src/theme/theme';
import { type as font } from '../../src/theme/type';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { SegmentedControl } from '../../src/ui/native/SegmentedControl';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { Card } from '../../src/ui/primitives/Card';
import { Column } from '../../src/ui/primitives/Column';
import { Row } from '../../src/ui/primitives/Row';
import { SettingsSwift } from '../../src/screens/settings/SettingsSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';
import { MAX_FONT_SCALE } from '../../src/theme/type';
import { useTips } from '../../src/state/tips';

/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Settings() {
  return swiftUIScreens() ? <SettingsSwift /> : <SettingsNative />;
}

/** A section title over one card of rows. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const j = useJariya();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sectionTitle, { color: j.soft }]}>
        {title}
      </Text>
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

  return (
    <LargeTitle title="Settings" bottomInset={contentInset}>
      <Column wide style={styles.stack}>
        <ShareBanner />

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
          <Row icon="bell" label={copy.settingsNotifications} comingSoon />
          <Row icon="download" label={copy.settingsDownloads} comingSoon />
          <Row icon="language" label={copy.settingsLanguage} subtitle={copy.settingsLanguageHint} comingSoon />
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
          <Row icon="people" label={copy.settingsFeedback} subtitle={copy.settingsFeedbackHint} comingSoon />
          <Row icon="mail" label={copy.settingsContact} subtitle={copy.settingsContactHint} comingSoon last />
        </Section>

        <Section title={copy.settingsAboutGroup}>
          <Row icon="heart" label={copy.settingsRate} comingSoon />
          <Row icon="share" label={copy.settingsShare} onPress={() => void shareJariya()} />
          <Row icon="sparkle" label={copy.settingsWhatsNew} onPress={() => router.push('/account/whats-new')} />
          <Row icon="lock" label={copy.settingsPrivacy} onPress={() => router.push('/account/privacy')} />
          <Row icon="file" label={copy.settingsTerms} comingSoon />
          <Row icon="info" label={copy.settingsAcknowledgements} onPress={() => router.push('/account/about')} last />
        </Section>

        <Section title={copy.settingsProfileGroup}>
          <Row icon="person" label={copy.settingsProfile} subtitle={copy.settingsProfileHint} onPress={() => router.push('/account/profile')} />
          <Row icon="profiles" label={copy.settingsFamily} onPress={() => router.navigate('/family')} last />
        </Section>
      </Column>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 4 },
  section: { gap: 8 },
  sectionTitle: { fontFamily: font.uiMedium, fontSize: 14, marginHorizontal: 8 },
  control: { paddingHorizontal: 16, paddingBottom: 14 },
  divider: { marginLeft: 54, height: StyleSheet.hairlineWidth },
});
