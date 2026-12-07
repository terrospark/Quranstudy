import { useMemo, useState } from 'react';
import {
  FlatList,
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
import { useJariya } from '../../theme/theme';
import { Segmented } from '../../ui/Segmented';
import { ChoicePill } from '../../ui/primitives/ChoicePill';
import { SfSymbol } from '../../ui/native/Symbol';
import { SettingsGroup, SettingsRow } from '../../ui/SettingsGroup';
import { cityById, PRAYER_CITIES } from '../prayer/cities';
import { usePrayerLocation } from '../prayer/location';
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

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  const j = useJariya();
  return (
    <View style={styles.choice}>
      <Text style={[styles.controlLabel, { color: j.soft }]}>{label}</Text>
      {children}
    </View>
  );
}

export function CityPicker({ visible, onClose, onSelect }: { visible: boolean; onClose: () => void; onSelect: (id: string) => void }) {
  const j = useJariya();
  const [query, setQuery] = useState('');
  const cities = useMemo(
    () => PRAYER_CITIES.filter((city) => `${city.name} ${city.country}`.toLowerCase().includes(query.trim().toLowerCase())),
    [query],
  );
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
          style={[styles.search, { color: j.ink, borderColor: j.cardBorder, backgroundColor: j.card }]}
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
              style={[styles.cityRow, { borderBottomColor: j.cardBorder }]}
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

/** Shared settings controls for the native and SwiftUI Settings tabs. */
export function PrayerSettingsPanel() {
  const j = useJariya();
  const settings = usePrayerSettings();
  const { status, request } = usePrayerLocation();
  const [cityPicker, setCityPicker] = useState(false);
  const city = cityById(settings.cityId);
  const methods = methodLabels();
  const highLatitude = highLatitudeLabels();
  const prayers = prayerLabels();

  return (
    <View style={styles.stack}>
      <SettingsGroup title={copy.settingsPrayerTimes}>
        <SettingsRow
          icon={<SfSymbol name="map" color={j.ink} size={20} />}
          label={settings.useDeviceLocation && status === 'available' ? copy.prayerCurrentLocationName : city.name}
          hint={settings.useDeviceLocation
            ? (status === 'denied' || status === 'unavailable' ? copy.prayerLocationFallback(city.name) : copy.prayerUsingDeviceLocation)
            : copy.prayerCityHint(city.country)}
          onPress={() => setCityPicker(true)}
        />
        <SettingsRow
          icon={<SfSymbol name="sun" color={j.ink} size={20} />}
          label={copy.prayerCurrentLocation}
          hint={status === 'denied' ? copy.prayerLocationDenied(city.name) : status === 'unavailable' ? copy.prayerLocationUnavailable(city.name) : status === 'loading' ? copy.prayerLocationLoading : copy.prayerCurrentLocationHint}
          onPress={() => {
            settings.setUseDeviceLocation(true);
            void request();
          }}
        />
        <Segmented
          label={copy.prayerCalculationMethod}
          options={CALCULATION_METHODS.map((m) => ({ value: m.value, label: methods[m.value] ?? m.label }))}
          value={settings.method}
          onChange={settings.setMethod}
        />
        {(() => {
          const spec = METHOD_SPECS[settings.method] ?? METHOD_SPECS.mwl;
          return (
            <View testID="prayer-method-spec" style={styles.specBox}>
              <Text style={[styles.specText, { color: j.muted }]}>
                {`${prayers.Fajr} ${spec.fajrAngle}° · ${prayers.Isha} ${spec.ishaSpec}${spec.maghribSpec ? ` · ${prayers.Maghrib} ${spec.maghribSpec}` : ''} · ${spec.region}`}
              </Text>
            </View>
          );
        })()}
        <Choice label={copy.prayerAsrCalculation}>
          <ChoicePill
            label={copy.prayerAsrCalculation}
            options={asrOptions()}
            value={settings.asrSchool}
            onChange={settings.setAsrSchool}
          />
        </Choice>
        {settings.setHighLatitudeRule ? (
          <Choice label={copy.prayerHighLatitude}>
            <ChoicePill
              label={copy.prayerHighLatitude}
              options={HIGH_LATITUDE_RULES.map((rule) => ({ value: rule.value, label: highLatitude[rule.value] ?? rule.label }))}
              value={settings.highLatitudeRule ?? 'auto'}
              onChange={(rule) => settings.setHighLatitudeRule?.(rule as HighLatitudeRuleId)}
            />
          </Choice>
        ) : null}
        <Choice label={copy.prayerHijriAdjustment}>
          <ChoicePill
            label={copy.prayerHijriAdjustment}
            options={hijriOptions()}
            value={String(settings.hijriAdjustment)}
            onChange={(value) => settings.setHijriAdjustment(Number(value) as -1 | 0 | 1)}
          />
        </Choice>
      </SettingsGroup>

      <PrayerColoursSettings />

      <SettingsGroup title={copy.settingsPrayerNotifications}>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={[styles.rowLabel, { color: j.ink }]}>{copy.prayerReminder}</Text>
            <Text style={[styles.rowHint, { color: j.muted }]}>{copy.prayerReminderHint}</Text>
          </View>
          <Switch
            accessibilityLabel={copy.prayerReminder}
            value={settings.notificationsEnabled}
            onValueChange={(on) => { void setPrayerNotificationsEnabled(settings, on); }}
            trackColor={{ true: j.accent, false: j.ringTrack }}
          />
        </View>
        {settings.notificationsEnabled ? (
          <>
            {PRAYER_NAMES.map((prayer: PrayerName, index) => (
              <View key={prayer} style={styles.switchRow}>
                <Text style={[styles.rowLabel, styles.switchText, { color: j.ink }]}>{prayers[prayer]}</Text>
                <Switch
                  accessibilityLabel={copy.prayerReminderAccessibilityLabel(prayers[prayer])}
                  value={settings.enabledPrayers[prayer]}
                  onValueChange={(enabled) => settings.setPrayerEnabled(prayer, enabled)}
                  trackColor={{ true: j.accent, false: j.ringTrack }}
                />
                {index < PRAYER_NAMES.length - 1 ? <View style={[styles.separator, { backgroundColor: j.cardBorder }]} /> : null}
              </View>
            ))}
            <Choice label={copy.prayerReminderTiming}>
              <ChoicePill
                label={copy.prayerReminderTiming}
                options={advanceOptions()}
                value={String(settings.advanceMinutes)}
                onChange={(value) => settings.setAdvanceMinutes(Number(value) as typeof settings.advanceMinutes)}
              />
            </Choice>
          </>
        ) : null}
      </SettingsGroup>
      <CityPicker visible={cityPicker} onClose={() => setCityPicker(false)} onSelect={settings.setCity} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  choice: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  specBox: { paddingHorizontal: 16, paddingBottom: 8, marginTop: -4 },
  specText: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17 },
  controlLabel: { fontFamily: 'Inter-Medium', fontSize: 14 },
  switchRow: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 14 },
  switchText: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: 'Inter-Regular', fontSize: 16 },
  rowHint: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  separator: { position: 'absolute', left: 54, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  modal: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  modalTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 24 },
  search: { height: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontFamily: 'Inter-Regular', marginBottom: 10 },
  cityRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
});
