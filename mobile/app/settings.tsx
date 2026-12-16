import { router } from '../src/navigation/router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { copy } from '../src/copy';
import { GuestAccountCard } from '../src/features/guest/GuestCards';
import { ReminderSettingsPanel } from '../src/features/settings/ReminderSettings';
import { type SettingsSection, settingsSections, useSettingsFilter } from '../src/features/settings/sections';
import { useSettingsGroups } from '../src/features/settings/settingsGroups';
import { SettingsLookCard } from '../src/features/settings/SettingsLook';
import { HeaderIconButton, SettingsCard, SettingsItems } from '../src/features/settings/SettingsParts';
import { settingsText } from '../src/features/settings/settingsText';
import { SettingsSwift } from '../src/screens/settings/SettingsSwift';
import { useJariya } from '../src/theme/theme';
import { MAX_FONT_SCALE, type as font } from '../src/theme/type';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { LargeTitle } from '../src/ui/LargeTitle';
import { Column } from '../src/ui/primitives/Column';
import { swiftUIScreens } from '../src/ui/swift/available';

// A stack screen above the tabs, opened from the profile button.
const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Settings() {
  return swiftUIScreens() ? <SettingsSwift /> : <SettingsNative />;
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
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => onChange(o.value)}
            style={[styles.pill, { backgroundColor: on ? j.buttonFill : j.tintFill }]}
          >
            <Text accessible={false} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillText, { color: on ? j.buttonInk : j.tintInk }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SettingsNative() {
  const j = useJariya();
  const { filter, choose, shows } = useSettingsFilter();
  const [timesOpen, setTimesOpen] = useState(false);
  const { guest, groups, version } = useSettingsGroups({ open: timesOpen, toggle: () => setTimesOpen((o) => !o) });

  return (
    <LargeTitle
      title={copy.settingsTitle}
      top={<HeaderIconButton testID="settings-back" icon="back" label={settingsText.back} onPress={leave} />}
    >
      <Column wide style={styles.stack}>
        <Filter value={filter} onChange={choose} />

        {shows('look') ? (
          <SettingsCard title={copy.settingsFilterLook}>
            <SettingsLookCard />
          </SettingsCard>
        ) : null}

        {groups.map((group) =>
          !shows(group.id) ? null : group.id === 'family' && guest ? (
            <GuestAccountCard key={group.id} />
          ) : (
            <View key={group.id} style={styles.group}>
              <SettingsItems title={group.title} items={group.items} />
              {group.id === 'reminders' && timesOpen ? <ReminderSettingsPanel /> : null}
            </View>
          ),
        )}

        {shows('about') ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.footer, { color: j.muted }]}>
            {`${settingsText.footerBy}\n${copy.settingsAppVersionValue(version)}`}
          </Text>
        ) : null}
      </Column>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 18, paddingTop: 4 },
  filter: { gap: 8, paddingHorizontal: 2, paddingVertical: 2 },
  pill: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center' },
  pillText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  group: { gap: 12 },
  footer: { fontFamily: font.ui, fontSize: 12.5, lineHeight: 18, textAlign: 'center', paddingVertical: 8 },
});
