import { router } from '../src/navigation/router';
import { StyleSheet } from 'react-native';
import { copy } from '../src/copy';
import { PrayerSettingsPanel } from '../src/features/settings/PrayerSettings';
import { HeaderIconButton } from '../src/features/settings/SettingsParts';
import { settingsText } from '../src/features/settings/settingsText';
import { useJariya } from '../src/theme/theme';
import { MAX_FONT_SCALE, type as font } from '../src/theme/type';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { LargeTitle } from '../src/ui/LargeTitle';
import { Column } from '../src/ui/primitives/Column';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

/** Prayer times, opened from the Prayer times row in Settings: city, method, Hijri and reminders. */
export default function PrayerSettingsScreen() {
  const j = useJariya();
  return (
    <LargeTitle
      title={copy.settingsPrayerTimes}
      top={<HeaderIconButton testID="prayer-settings-back" icon="back" label={settingsText.backToSettings} onPress={leave} />}
    >
      <Column wide style={styles.stack}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.subtitle, { color: j.muted }]}>
          {settingsText.prayerSubtitle}
        </Text>
        <PrayerSettingsPanel />
      </Column>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  subtitle: { fontFamily: font.ui, fontSize: 14, lineHeight: 19 },
  stack: { gap: 16, paddingBottom: 24 },
});
