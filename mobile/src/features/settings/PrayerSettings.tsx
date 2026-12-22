import { useEffect, useState, type ReactNode } from 'react';
import * as Location from 'expo-location';
import {
  AppState,
  FlatList,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { setPrayerNotificationsEnabled } from '../prayer/notifications';
import { radius, size, space } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { cityById, PRAYER_CITIES } from '../prayer/cities';
import { usePrayerLocation } from '../prayer/location';
import { resolvePrayerLocation } from '../prayer/resolveLocation';
import {
  CALCULATION_METHODS,
  HIGH_LATITUDE_RULES,
  METHOD_SPECS,
  PRAYER_NAMES,
  type CalculationMethodId,
  type HighLatitudeRuleId,
  type PrayerName,
} from '../prayer/times';
import { HIJRI_ADJUSTMENTS, NOTIFICATION_ADVANCES, usePrayerSettings } from '../prayer/settings';
import { PrayerColoursSettings } from './PrayerColoursSettings';
import { PillChoice, SettingsCard, SettingsItemRow } from './SettingsParts';
import { settingsText } from './settingsText';

// Option labels are built when the panel renders, so they follow the app language.
const asrOptions = () => [
  { value: 'standard', label: copy.prayerAsrStandard },
  { value: 'hanafi', label: copy.prayerAsrHanafi },
] as const;
const hijriOptions = () => HIJRI_ADJUSTMENTS.map((value) => ({
  value: String(value),
  label: value > 0 ? copy.prayerHijriPlusDay : value < 0 ? copy.prayerHijriMinusDay : copy.prayerHijriNone,
}));
const advanceOptions = () => NOTIFICATION_ADVANCES.map((value) => ({
  value: String(value),
  label: value === 0 ? copy.prayerReminderAtTime : copy.prayerReminderMinutes(value),
}));
const methodLabels = (): Record<CalculationMethodId, string> => ({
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
});
const highLatitudeLabels = (): Record<HighLatitudeRuleId, string> => ({
  auto: copy.prayerHighLatAuto,
  'middle-of-the-night': copy.prayerHighLatMidNight,
  'seventh-of-the-night': copy.prayerHighLatSeventh,
  'twilight-angle': copy.prayerHighLatAngle,
});
const prayerLabels = (): Record<PrayerName, string> => ({
  Fajr: copy.prayerFajr,
  Dhuhr: copy.prayerDhuhr,
  Asr: copy.prayerAsr,
  Maghrib: copy.prayerMaghrib,
  Isha: copy.prayerIsha,
});

export function CityPicker({ visible, onClose, onSelect }: { visible: boolean; onClose: () => void; onSelect: (id: string) => void }) {
  const j = useJariya();
  const [query, setQuery] = useState('');
  const cities = PRAYER_CITIES.filter((city) => `${city.name} ${city.country}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.modal, { backgroundColor: j.bg }]}>
        <View style={styles.modalHeader}>
          <Text style={[styles.modalTitle, { color: j.ink }]}>{copy.prayerChooseCity}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.prayerCityPickerClose} onPress={onClose}>
            <Text style={{ color: j.accent }}>{copy.done}</Text>
          </Pressable>
        </View>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={copy.prayerCitySearch}
          placeholderTextColor={j.muted}
          accessibilityLabel={copy.prayerCitySearch}
          style={[styles.modalSearch, { color: j.ink, borderColor: j.cardBorder, backgroundColor: j.card }]}
        />
        <FlatList
          data={cities}
          keyExtractor={(city) => city.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${item.country}`}
              onPress={() => {
                onSelect(item.id);
                onClose();
              }}
              style={[styles.modalCityRow, { borderBottomColor: j.cardBorder }]}
            >
              <Text style={{ color: j.ink }}>{item.name}</Text>
              <Text style={{ color: j.muted }}>{item.country}</Text>
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

/** City as a row that opens a search field and the matching cities in place, under the row. */
function CitySearch() {
  const j = useJariya();
  const settings = usePrayerSettings();
  const { status } = usePrayerLocation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const city = cityById(settings.cityId);
  // The place the times are worked out for: not always the saved city, when the phone's own place is wanted but refused.
  const place = resolvePrayerLocation(settings, null);
  const here = settings.useDeviceLocation && status === 'available';
  const needle = query.trim().toLowerCase();
  const cities = PRAYER_CITIES.filter((c) => `${c.name} ${c.country}`.toLowerCase().includes(needle));
  return (
    <>
      <SettingsItemRow
        first
        item={{
          id: 'prayer-city',
          icon: 'map',
          label: settingsText.city,
          hint: settings.useDeviceLocation
            ? (status === 'denied' || status === 'unavailable' ? copy.prayerLocationFallback(place.name) : copy.prayerUsingDeviceLocation)
            : copy.prayerCityHint(city.country),
          value: here ? copy.prayerCurrentLocationName : place.name,
          expanded: open,
          onPress: () => setOpen((o) => !o),
        }}
      />
      {open ? (
        <View testID="prayer-city-search" style={styles.search}>
          <TextInput
            testID="prayer-city-query"
            value={query}
            onChangeText={setQuery}
            placeholder={copy.prayerCitySearch}
            placeholderTextColor={j.muted}
            accessibilityLabel={copy.prayerCitySearch}
            autoCorrect={false}
            style={[styles.searchField, { color: j.ink, borderColor: j.cardBorder, backgroundColor: j.bg }]}
          />
          {cities.length === 0 ? (
            <Text style={[styles.empty, { color: j.muted }]}>{settingsText.citySearchEmpty}</Text>
          ) : (
            cities.map((c) => {
              const on = c.id === settings.cityId && !settings.useDeviceLocation;
              return (
                <Pressable
                  key={c.id}
                  testID={`prayer-city-${c.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.name}, ${c.country}`}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    settings.setCity(c.id);
                    setOpen(false);
                    setQuery('');
                  }}
                  style={[styles.cityRow, { borderTopColor: j.cardBorder }]}
                >
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cityName, { color: on ? j.accent : j.ink }]}>
                    {c.name}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cityCountry, { color: j.muted }]}>
                    {c.country}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>
      ) : null}
    </>
  );
}

/** A label over a set of pill chips, inside a settings card. */
function Choice({ label, children }: { label: string; children: ReactNode }) {
  const j = useJariya();
  return (
    <View style={[styles.choice, { borderTopColor: j.cardBorder }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.controlLabel, { color: j.ink }]}>{label}</Text>
      {children}
    </View>
  );
}

/**
 * Every prayer setting: where and how times are worked out, the card colours, and reminders.
 * The body of the Prayer times screen (app/prayer-settings.tsx).
 */
export function PrayerSettingsPanel() {
  const j = useJariya();
  const settings = usePrayerSettings();
  const { status, request } = usePrayerLocation();
  const refused = settings.useDeviceLocation && status === 'denied';
  // Back from the phone's settings with location allowed: use it without a second tap.
  useEffect(() => {
    if (!refused) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void Location.getForegroundPermissionsAsync().then(
        (permission) => {
          if (permission.granted) void request();
        },
        () => undefined,
      );
    });
    return () => sub.remove();
  }, [refused, request]);
  // The place the times are worked out for, also when the phone's own place is wanted but refused.
  const place = resolvePrayerLocation(settings, null);
  const methods = methodLabels();
  const highLatitude = highLatitudeLabels();
  const prayers = prayerLabels();
  const spec = METHOD_SPECS[settings.method] ?? METHOD_SPECS.mwl;
  const locationHint = status === 'denied'
    ? copy.prayerLocationDenied(place.name)
    : status === 'unavailable'
      ? copy.prayerLocationUnavailable(place.name)
      : status === 'loading'
        ? copy.prayerLocationLoading
        : copy.prayerCurrentLocationHint;

  return (
    <View style={styles.stack}>
      <SettingsCard title={copy.settingsPrayerTimes}>
        <CitySearch />
        <SettingsItemRow
          item={{
            id: 'prayer-location',
            icon: 'sun',
            label: copy.prayerCurrentLocation,
            hint: locationHint,
            toggle: {
              on: settings.useDeviceLocation,
              set: (on) => {
                settings.setUseDeviceLocation(on);
                if (on) void request();
              },
            },
          }}
        />
        {refused ? (
          <Pressable
            testID="prayer-open-settings"
            accessibilityRole="button"
            accessibilityLabel={copy.reminderOpenSettings}
            onPress={() => void Linking.openSettings()}
            style={[styles.openSettings, { borderColor: j.cardBorder }]}
          >
            <Text style={[styles.openSettingsText, { color: j.accent }]}>{copy.reminderOpenSettings}</Text>
          </Pressable>
        ) : null}
        <Choice label={copy.prayerCalculationMethod}>
          <PillChoice
            label={copy.prayerCalculationMethod}
            options={CALCULATION_METHODS.map((m) => ({ value: m.value, label: methods[m.value] ?? m.label }))}
            value={settings.method}
            onChange={settings.setMethod}
            testIDPrefix="prayer-method"
          />
          <Text testID="prayer-method-spec" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.specText, { color: j.muted }]}>
            {`${prayers.Fajr} ${spec.fajrAngle}° · ${prayers.Isha} ${spec.ishaSpec}${spec.maghribSpec ? ` · ${prayers.Maghrib} ${spec.maghribSpec}` : ''} · ${spec.region}`}
          </Text>
        </Choice>
        <Choice label={copy.prayerAsrCalculation}>
          <PillChoice
            label={copy.prayerAsrCalculation}
            options={asrOptions()}
            value={settings.asrSchool}
            onChange={settings.setAsrSchool}
            testIDPrefix="prayer-asr"
          />
        </Choice>
        {settings.setHighLatitudeRule ? (
          <Choice label={copy.prayerHighLatitude}>
            <PillChoice
              label={copy.prayerHighLatitude}
              options={HIGH_LATITUDE_RULES.map((rule) => ({ value: rule.value, label: highLatitude[rule.value] ?? rule.label }))}
              value={settings.highLatitudeRule ?? 'auto'}
              onChange={(rule) => settings.setHighLatitudeRule?.(rule)}
              testIDPrefix="prayer-high-latitude"
            />
          </Choice>
        ) : null}
        <Choice label={copy.prayerHijriAdjustment}>
          <PillChoice
            label={copy.prayerHijriAdjustment}
            options={hijriOptions()}
            value={String(settings.hijriAdjustment)}
            onChange={(value) => settings.setHijriAdjustment(Number(value) as -1 | 0 | 1)}
            testIDPrefix="prayer-hijri"
          />
        </Choice>
      </SettingsCard>

      <SettingsCard title={copy.settingsPrayerNotifications}>
        <SettingsItemRow
          first
          item={{
            id: 'prayer-reminders',
            icon: 'bell',
            label: copy.prayerReminder,
            hint: copy.prayerReminderHint,
            toggle: { on: settings.notificationsEnabled, set: (on) => void setPrayerNotificationsEnabled(settings, on) },
          }}
        />
        {settings.notificationsEnabled ? (
          <>
            {PRAYER_NAMES.map((prayer: PrayerName) => (
              <View key={prayer} style={[styles.switchRow, { borderTopColor: j.cardBorder }]}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowLabel, { color: j.ink }]}>{prayers[prayer]}</Text>
                <Switch
                  testID={`prayer-enabled-${prayer}`}
                  accessibilityLabel={copy.prayerReminderAccessibilityLabel(prayers[prayer])}
                  value={settings.enabledPrayers[prayer]}
                  onValueChange={(enabled) => settings.setPrayerEnabled(prayer, enabled)}
                  trackColor={{ true: j.accent, false: j.ringTrack }}
                />
              </View>
            ))}
            <Choice label={copy.prayerReminderTiming}>
              <PillChoice
                label={copy.prayerReminderTiming}
                options={advanceOptions()}
                value={String(settings.advanceMinutes)}
                onChange={(value) => settings.setAdvanceMinutes(Number(value) as typeof settings.advanceMinutes)}
                testIDPrefix="prayer-advance"
              />
            </Choice>
          </>
        ) : null}
      </SettingsCard>

      <PrayerColoursSettings />
    </View>
  );
}

const styles = StyleSheet.create({
  openSettings: { alignSelf: 'flex-start', minHeight: 44, marginHorizontal: space.lg, marginBottom: space.md, paddingHorizontal: space.lg, borderWidth: 1, borderRadius: radius.pill, justifyContent: 'center' },
  openSettingsText: { fontFamily: 'Inter-Medium', fontSize: size.subhead },
  stack: { gap: 18 },
  choice: { gap: 10, paddingHorizontal: 14, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  controlLabel: { fontFamily: font.uiSemiBold, fontSize: 14 },
  specText: { fontFamily: font.ui, fontSize: 12, lineHeight: 17 },
  switchRow: { minHeight: 52, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: StyleSheet.hairlineWidth },
  rowLabel: { flex: 1, fontFamily: font.ui, fontSize: 15 },
  search: { paddingHorizontal: 14, paddingBottom: 6, gap: 4 },
  searchField: { minHeight: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontFamily: font.ui, fontSize: 15, marginBottom: 4 },
  empty: { fontFamily: font.ui, fontSize: 13, paddingVertical: 12 },
  cityRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: StyleSheet.hairlineWidth },
  cityName: { flex: 1, fontFamily: font.uiSemiBold, fontSize: 15 },
  cityCountry: { fontFamily: font.ui, fontSize: 13 },
  modal: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  modalTitle: { fontFamily: font.display, fontSize: 24 },
  modalSearch: { height: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontFamily: font.ui, marginBottom: 10 },
  modalCityRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
});
