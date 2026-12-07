import Constants from 'expo-constants';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Linking } from 'react-native';
import { Button, Divider, HStack, Image, Picker, RNHostView, Spacer, Text, Toggle, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityLabel,
  foregroundStyle,
  frame,
  padding,
  pickerStyle,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { useActiveLearnerId } from '../../api/queries';
import { useReadingStats } from '../../api/reading';
import { TOTAL_AYAT } from '../../api/types';
import { useLanguageName } from '../../i18n/store';
import { copy } from '../../copy';
import { PRAYER_CITIES, cityById } from '../../features/prayer/cities';
import { setPrayerNotificationsEnabled } from '../../features/prayer/notifications';
import { usePrayerLocation } from '../../features/prayer/location';
import { METHOD_SPECS, PRAYER_NAMES, type CalculationMethodId, type PrayerName } from '../../features/prayer/times';
import { HIJRI_ADJUSTMENTS, NOTIFICATION_ADVANCES, usePrayerSettings } from '../../features/prayer/settings';
import { PrayerColoursSwift } from '../../features/settings/swift/PrayerColoursSwift';
import { ReminderSettingsSwift } from '../../features/settings/swift/ReminderSettingsSwift';
import { shareJariya } from '../../features/settings/share';
import { formatCompact, formatPercent } from '../../format';
import { useJariya } from '../../theme/theme';
import { SF } from '../../ui/native/Symbol';
import { SwiftCard, SwiftScreen, SwiftSectionLabel, swiftFont, tappable } from '../../ui/swift';
import { SwiftChips } from '../../ui/swift/SwiftChips';
import { APPEARANCES } from '../../features/settings/options';
import { settingsSections, useReciterName, useSettingsFilter } from '../../features/settings/sections';
import { useReaderSettings } from '../../features/reader/readerSettings';
import { useThemeSettings } from '../../theme/settings';
import type { IconName } from '../../ui/icons';
import { useTips } from '../../state/tips';
import { useIsGuest } from '../../state/auth';
import { GuestAccountCard } from '../../features/guest/GuestCards';

type RowProps = {
  icon: IconName;
  label: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  last?: boolean;
};

/** A paper settings row as SwiftUI: monochrome icon, wrapping text and a quiet chevron. */
export function SwiftRow({ icon, label, subtitle, onPress, trailing, last }: RowProps) {
  const j = useJariya();
  const a11y = subtitle ? `${label}, ${subtitle}` : label;
  return (
    <VStack alignment="leading" spacing={0}>
      <HStack
        spacing={14}
        alignment="center"
        modifiers={[
          frame({ minHeight: 56 }),
          ...(onPress ? tappable(a11y, onPress) : [accessibilityElement('ignore'), accessibilityLabel(a11y)]),
        ]}
      >
        <Image systemName={(SF[icon] ?? 'circle') as SFSymbol} size={22} color={j.ink} />
        <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          <Text modifiers={[swiftFont('ui', 17), foregroundStyle(j.ink)]}>{label}</Text>
          {subtitle ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.muted)]}>{subtitle}</Text> : null}
        </VStack>
        <Spacer />
        {trailing}
        {onPress && !trailing ? <Image systemName="chevron.forward" size={16} color={j.ink} /> : null}
      </HStack>
      {last ? null : <Divider modifiers={[padding({ leading: 38 })]} />}
    </VStack>
  );
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <VStack alignment="leading" spacing={8}>
      <SwiftSectionLabel>{title}</SwiftSectionLabel>
      <SwiftCard>{children}</SwiftCard>
    </VStack>
  );
}

export function Choice({ label, children, last }: { label: string; children: ReactNode; last?: boolean }) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={8} modifiers={[padding({ vertical: 8 }), frame({ maxWidth: Infinity })]}>
      <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{label}</Text>
      {children}
      {last ? null : <Divider />}
    </VStack>
  );
}

function PrayerSettingsSwift() {
  const j = useJariya();
  const settings = usePrayerSettings();
  const { status, request } = usePrayerLocation();
  const city = cityById(settings.cityId);
  const methodLabels: Record<CalculationMethodId, string> = {
    mwl: copy.prayerMethodMwl,
    isna: copy.prayerMethodIsna,
    'umm-al-qura': copy.prayerMethodUmmAlQura,
    egyptian: copy.prayerMethodEgyptian,
    karachi: copy.prayerMethodKarachi,
    moonsighting: copy.prayerMethodMoonsighting,
    dubai: copy.prayerMethodDubai,
    qatar: copy.prayerMethodQatar,
    kuwait: copy.prayerMethodKuwait,
    singapore: copy.prayerMethodSingapore,
    turkey: copy.prayerMethodTurkey,
    tehran: copy.prayerMethodTehran,
  };
  const activeSpec = METHOD_SPECS[settings.method] ?? METHOD_SPECS.mwl;
  const prayerLabels: Record<PrayerName, string> = {
    Fajr: copy.prayerFajr,
    Dhuhr: copy.prayerDhuhr,
    Asr: copy.prayerAsr,
    Maghrib: copy.prayerMaghrib,
    Isha: copy.prayerIsha,
  };
  const locationHint = settings.useDeviceLocation
    ? status === 'denied'
      ? copy.prayerLocationDenied(city.name)
      : status === 'unavailable'
        ? copy.prayerLocationUnavailable(city.name)
        : status === 'loading'
          ? copy.prayerLocationLoading
          : status === 'available'
            ? copy.prayerCurrentLocationHint
            : copy.prayerUsingDeviceLocation
    : copy.prayerCityHint(city.country);
  const advanceLabel = (minutes: number) =>
    minutes === 0 ? copy.prayerReminderAtTime : copy.prayerReminderMinutes(minutes);

  return (
    <>
      <Group title={copy.settingsPrayerTimes}>
        <SwiftRow
          icon="map"
          label={copy.prayerCity}
          subtitle={`${city.name} · ${city.country}`}
          trailing={
            <Picker
              label={city.name}
              selection={settings.cityId}
              onSelectionChange={(value) => settings.setCity(String(value))}
              modifiers={[pickerStyle('menu'), accessibilityLabel(copy.prayerCity), frame({ minHeight: 44 })]}
            >
              {PRAYER_CITIES.map((item) => (
                <Text key={item.id} modifiers={[tag(item.id), swiftFont('ui', 16)]}>
                  {`${item.name} · ${item.country}`}
                </Text>
              ))}
            </Picker>
          }
        />
        <SwiftRow
          icon="sun"
          label={copy.prayerCurrentLocation}
          subtitle={locationHint}
          trailing={
            <Toggle
              isOn={settings.useDeviceLocation}
              onIsOnChange={(enabled) => {
                settings.setUseDeviceLocation(enabled);
                if (enabled) void request();
              }}
              modifiers={[tint(j.accent), accessibilityLabel(copy.prayerCurrentLocation)]}
            />
          }
        />
        <SwiftRow
          icon="sun"
          label={copy.prayerCalculationMethod}
          subtitle={`Fajr ${activeSpec.fajrAngle}° · Isha ${activeSpec.ishaSpec}`}
          trailing={
            <Picker
              label={methodLabels[settings.method] ?? copy.prayerMethodMwl}
              selection={settings.method}
              onSelectionChange={(value) => settings.setMethod(value as typeof settings.method)}
              modifiers={[pickerStyle('menu'), accessibilityLabel(copy.prayerCalculationMethod), frame({ minHeight: 44 })]}
            >
              {Object.entries(methodLabels).map(([value, label]) => (
                <Text key={value} modifiers={[tag(value), swiftFont('ui', 16)]}>
                  {label}
                </Text>
              ))}
            </Picker>
          }
        />
        <Choice label={copy.prayerAsrCalculation}>
          <Picker
            label={copy.prayerAsrCalculation}
            selection={settings.asrSchool}
            onSelectionChange={(value) => settings.setAsrSchool(value as typeof settings.asrSchool)}
            modifiers={[
              pickerStyle('segmented'),
              accessibilityLabel(copy.prayerAsrCalculation),
              frame({ maxWidth: Infinity, minHeight: 44 }),
            ]}
          >
            <Text modifiers={[tag('standard'), swiftFont('uiMedium', 15)]}>{copy.prayerAsrStandard}</Text>
            <Text modifiers={[tag('hanafi'), swiftFont('uiMedium', 15)]}>{copy.prayerAsrHanafi}</Text>
          </Picker>
        </Choice>
        <Choice label={copy.prayerHijriAdjustment} last>
          <Picker
            label={copy.prayerHijriAdjustment}
            selection={String(settings.hijriAdjustment)}
            onSelectionChange={(value) => settings.setHijriAdjustment(Number(value) as (typeof HIJRI_ADJUSTMENTS)[number])}
            modifiers={[
              pickerStyle('segmented'),
              accessibilityLabel(copy.prayerHijriAdjustment),
              frame({ maxWidth: Infinity, minHeight: 44 }),
            ]}
          >
            <Text modifiers={[tag('-1'), swiftFont('uiMedium', 15)]}>{copy.prayerHijriMinusOne}</Text>
            <Text modifiers={[tag('0'), swiftFont('uiMedium', 15)]}>{copy.prayerHijriZero}</Text>
            <Text modifiers={[tag('1'), swiftFont('uiMedium', 15)]}>{copy.prayerHijriPlusOne}</Text>
          </Picker>
        </Choice>
      </Group>

      <PrayerColoursSwift />

      <Group title={copy.settingsPrayerNotifications}>
        <SwiftRow
          icon="bell"
          label={copy.prayerReminder}
          subtitle={copy.prayerReminderHint}
          trailing={
            <Toggle
              isOn={settings.notificationsEnabled}
              onIsOnChange={(on) => { void setPrayerNotificationsEnabled(settings, on); }}
              modifiers={[tint(j.accent), accessibilityLabel(copy.prayerReminder)]}
            />
          }
        />
        {settings.notificationsEnabled ? (
          <>
            {PRAYER_NAMES.map((prayer) => (
              <SwiftRow
                key={prayer}
                icon="bell"
                label={prayerLabels[prayer]}
                trailing={
                  <Toggle
                    isOn={settings.enabledPrayers[prayer]}
                    onIsOnChange={(enabled) => settings.setPrayerEnabled(prayer, enabled)}
                    modifiers={[
                      tint(j.accent),
                      accessibilityLabel(copy.prayerReminderAccessibilityLabel(prayerLabels[prayer])),
                    ]}
                  />
                }
              />
            ))}
            <SwiftRow
              icon="bell"
              label={copy.prayerReminderTiming}
              last
              trailing={
                <Picker
                  label={advanceLabel(settings.advanceMinutes)}
                  selection={String(settings.advanceMinutes)}
                  onSelectionChange={(value) => settings.setAdvanceMinutes(Number(value) as typeof settings.advanceMinutes)}
                  modifiers={[pickerStyle('menu'), accessibilityLabel(copy.prayerReminderTiming), frame({ minHeight: 44 })]}
                >
                  {NOTIFICATION_ADVANCES.map((minutes) => (
                    <Text key={minutes} modifiers={[tag(String(minutes)), swiftFont('ui', 16)]}>
                      {advanceLabel(minutes)}
                    </Text>
                  ))}
                </Picker>
              }
            />
          </>
        ) : null}
      </Group>
    </>
  );
}

/** The Settings tab as a SwiftUI screen: settings controls stay native and share the app stores. */
export function SettingsSwift() {
  const guest = useIsGuest();
  const activeId = useActiveLearnerId();
  const stats = useReadingStats(activeId);
  const share = () => void shareJariya();
  const appVersion = Constants.expoConfig?.version ?? '—';
  const languageName = useLanguageName();
  const j = useJariya();
  const { filter, choose, shows } = useSettingsFilter();
  const reciterName = useReciterName();
  const dim = useReaderSettings((st) => st.dimWhilePlaying);
  const appearance = useThemeSettings((st) => st.appearance);

  return (
    <SwiftScreen
      title={copy.settingsTitle}
      column="narrow"
      pushed
      testID="settings-swift"
      leading={
        <Button
          label="Back"
          systemImage="chevron.backward"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))}
          modifiers={[accessibilityLabel('Back')]}
        />
      }
    >
      <SwiftChips label={copy.settingsFilter} options={settingsSections()} value={filter} onChange={choose} />

      {shows('look') ? (
        <Group title={copy.settingsAppearance}>
          <Choice label={copy.settingsLookNow}>
            <Picker
              selection={appearance}
              onSelectionChange={(value) => useThemeSettings.getState().setAppearance(value as typeof appearance)}
              modifiers={[pickerStyle('segmented'), accessibilityLabel(copy.settingsLookNow)]}
            >
              {APPEARANCES.map((o) => (
                <Text key={o.value} modifiers={[tag(o.value)]}>
                  {o.label}
                </Text>
              ))}
            </Picker>
            <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{copy.settingsLookHint}</Text>
          </Choice>
          <SwiftRow icon="palette" label={copy.customizeTitle} subtitle={copy.customizeHint} onPress={() => router.push('/customize')} />
          <SwiftRow icon="gear" label={copy.settingsResetTips} subtitle={copy.settingsResetTipsHint} onPress={() => useTips.getState().reset()} last />
        </Group>
      ) : null}

      {!shows('family') ? null : guest ? (
        <RNHostView matchContents={{ vertical: true }}>
          <GuestAccountCard />
        </RNHostView>
      ) : (
        <Group title={copy.settingsProfileGroup}>
          <SwiftRow icon="person" label={copy.settingsProfile} subtitle={copy.settingsProfileHint} onPress={() => router.push('/account/profile')} />
          <SwiftRow icon="profiles" label={copy.settingsFamily} onPress={() => router.navigate('/family')} last />
        </Group>
      )}

      {shows('reading') ? (
        <Group title={copy.settingsReading}>
          <SwiftRow icon="book" label={copy.settingsReader} subtitle={copy.settingsReaderHint} onPress={() => router.push('/reader/settings')} />
          {guest ? null : (
            <SwiftRow
              icon="target"
              label={copy.settingsDailyGoal}
              onPress={activeId ? () => router.push({ pathname: '/family/daily-goal', params: { id: activeId } }) : undefined}
            />
          )}
          <SwiftRow
            icon="star"
            label={copy.settingsCounter}
            subtitle={stats.data ? `${formatCompact(stats.data.ayatRead)}${copy.ayatSuffix}` : undefined}
            onPress={() => router.navigate('/read')}
          />
          <SwiftRow
            icon="check"
            label={copy.settingsCompletion}
            subtitle={stats.data ? `${formatPercent(stats.data.ayatRead, TOTAL_AYAT)} · ${copy.ofAyat(stats.data.ayatRead, TOTAL_AYAT)}` : undefined}
            onPress={() => router.navigate('/read')}
            last
          />
        </Group>
      ) : null}

      {shows('listening') ? (
        <Group title={copy.settingsListening}>
          <SwiftRow icon="sound" label={copy.reciter} subtitle={reciterName ?? copy.settingsReciterHint} onPress={() => router.push('/reader/reciter')} />
          <SwiftRow
            icon="mode"
            label={copy.dimWhilePlaying}
            trailing={
              <Toggle
                isOn={dim}
                onIsOnChange={(on) => useReaderSettings.getState().setDimWhilePlaying(on)}
                modifiers={[tint(j.accent), accessibilityLabel(copy.dimWhilePlaying)]}
              />
            }
            last
          />
        </Group>
      ) : null}

      {shows('reminders') ? <ReminderSettingsSwift /> : null}

      {shows('reminders') ? <PrayerSettingsSwift /> : null}

      {shows('about') ? (
        <>
          <Group title={copy.settingsCommunity}>
            <SwiftRow icon="share" label={copy.settingsShare} onPress={share} />
            <SwiftRow
              icon="heart"
              label={copy.settingsDonate}
              subtitle={copy.settingsDonateHint}
              onPress={() => void Linking.openURL('https://alameenfoundation.org/#waqf')}
              last
            />
          </Group>

          <Group title={copy.settingsAboutGroup}>
            <SwiftRow icon="info" label={copy.settingsAppVersion} subtitle={copy.settingsAppVersionValue(appVersion)} />
            <SwiftRow icon="language" label={copy.settingsLanguage} subtitle={languageName} onPress={() => router.push('/language?from=settings')} />
            <SwiftRow icon="sparkle" label={copy.settingsWhatsNew} onPress={() => router.push('/account/whats-new')} />
            <SwiftRow icon="lock" label={copy.settingsPrivacy} onPress={() => router.push('/account/privacy')} />
            <SwiftRow icon="info" label={copy.settingsAcknowledgements} onPress={() => router.push('/account/about')} last />
          </Group>
        </>
      ) : null}
    </SwiftScreen>
  );
}
