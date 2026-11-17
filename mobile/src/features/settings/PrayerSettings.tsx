import { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { Segmented } from '../../ui/Segmented';
import { ChoicePill } from '../../ui/primitives/ChoicePill';
import { SfSymbol } from '../../ui/native/Symbol';
import { SettingsGroup, SettingsRow } from '../../ui/SettingsGroup';
import { cityById, PRAYER_CITIES } from '../prayer/cities';
import { usePrayerLocation } from '../prayer/location';
import { PRAYER_GRADIENTS, PRAYER_GRADIENT_IDS, prayerGradient } from '../prayer/gradients';
import { CALCULATION_METHODS, PRAYER_NAMES, type PrayerName } from '../prayer/times';
import { HIJRI_ADJUSTMENTS, NOTIFICATION_ADVANCES, usePrayerSettings } from '../prayer/settings';
import { usePrayerNotificationSync } from '../prayer/usePrayerNotificationSync';

const ASR_OPTIONS = [
  { value: 'standard', label: 'Standard' },
  { value: 'hanafi', label: 'Hanafi' },
] as const;
const HIJRI_OPTIONS = HIJRI_ADJUSTMENTS.map((value) => ({
  value: String(value),
  label: value > 0 ? '+1 day' : value < 0 ? '−1 day' : 'No adjustment',
}));
const ADVANCE_OPTIONS = NOTIFICATION_ADVANCES.map((value) => ({ value: String(value), label: value === 0 ? 'At time' : `${value} min` }));

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  const j = useJariya();
  return (
    <View style={styles.choice}>
      <Text style={[styles.controlLabel, { color: j.soft }]}>{label}</Text>
      {children}
    </View>
  );
}

function CityPicker({ visible, onClose, onSelect }: { visible: boolean; onClose: () => void; onSelect: (id: string) => void }) {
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
          <Text style={[styles.modalTitle, { color: j.ink }]}>Choose a city</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close city picker" onPress={onClose}>
            <Text style={{ color: j.accent }}>Done</Text>
          </Pressable>
        </View>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search cities"
          placeholderTextColor={j.muted}
          accessibilityLabel="Search cities"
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

function PrayerGradientPicker() {
  const j = useJariya();
  const { gradient: selectedGradient, setGradient } = usePrayerSettings();
  const choices = PRAYER_GRADIENT_IDS.map((id) => ({
    id,
    name: id === 'default' ? 'Default' : PRAYER_GRADIENTS.find((item) => item.id === id)!.name,
    gradient: prayerGradient(id, 'Fajr'),
  }));

  return (
    <View style={styles.gradientChoice}>
      <Text style={[styles.controlLabel, { color: j.soft }]}>Colour</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Colour" style={styles.gradientRow}>
          {choices.map(({ id, name, gradient }) => {
            const selected = selectedGradient === id;
            return (
              <Pressable
                key={id}
                testID={`prayer-gradient-${id}`}
                accessibilityRole="radio"
                accessibilityLabel={`${name} gradient`}
                accessibilityState={{ selected }}
                onPress={() => setGradient(id)}
                style={[styles.gradientTarget, { borderColor: selected ? j.ink : 'transparent' }]}
              >
                {gradient ? (
                  <SvgGradientSwatch id={id} colors={gradient.colors} startPoint={gradient.startPoint} endPoint={gradient.endPoint} />
                ) : (
                  <View style={[styles.gradientDefault, { backgroundColor: j.card, borderColor: j.cardBorder }]} />
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

function SvgGradientSwatch({
  id,
  colors,
  startPoint,
  endPoint,
}: {
  id: string;
  colors: readonly string[];
  startPoint: { x: number; y: number };
  endPoint: { x: number; y: number };
}) {
  return (
    <View style={styles.gradientSwatch} pointerEvents="none">
      <Svg width="32" height="32">
        <Defs>
          <LinearGradient
            id={`prayer-swatch-${id}`}
            x1={startPoint.x}
            y1={startPoint.y}
            x2={endPoint.x}
            y2={endPoint.y}
          >
            {colors.map((color, index) => (
              <Stop key={color} offset={index / (colors.length - 1)} stopColor={color} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect
          width="32"
          height="32"
          rx="8"
          fill={`url(#prayer-swatch-${id})`}
        />
      </Svg>
    </View>
  );
}

/** Shared settings controls for the native and SwiftUI Settings tabs. */
export function PrayerSettingsPanel() {
  const j = useJariya();
  const settings = usePrayerSettings();
  const { status, request } = usePrayerLocation();
  const [cityPicker, setCityPicker] = useState(false);
  usePrayerNotificationSync();
  const city = cityById(settings.cityId);

  return (
    <View style={styles.stack}>
      <SettingsGroup title="Prayer times">
        <SettingsRow
          icon={<SfSymbol name="map" color={j.ink} size={20} />}
          label={settings.useDeviceLocation && status === 'available' ? 'Current location' : city.name}
          hint={settings.useDeviceLocation
            ? (status === 'denied' || status === 'unavailable' ? `Location unavailable · using ${city.name}` : 'Using device location when available')
            : `${city.country} · tap to choose another city`}
          onPress={() => setCityPicker(true)}
        />
        <SettingsRow
          icon={<SfSymbol name="sun" color={j.ink} size={20} />}
          label="Use current location"
          hint={status === 'denied' ? `Permission declined · using ${city.name}` : status === 'unavailable' ? `Could not get location · using ${city.name}` : status === 'loading' ? 'Finding your location…' : 'Location is used only for prayer calculations'}
          onPress={() => {
            settings.setUseDeviceLocation(true);
            void request();
          }}
        />
        <Segmented
          label="Calculation method"
          options={CALCULATION_METHODS}
          value={settings.method}
          onChange={settings.setMethod}
        />
        <Choice label="Asr calculation">
          <ChoicePill
            label="Asr calculation"
            options={ASR_OPTIONS}
            value={settings.asrSchool}
            onChange={settings.setAsrSchool}
          />
        </Choice>
        <Choice label="Hijri date adjustment">
          <ChoicePill
            label="Hijri date adjustment"
            options={HIJRI_OPTIONS}
            value={String(settings.hijriAdjustment)}
            onChange={(value) => settings.setHijriAdjustment(Number(value) as -1 | 0 | 1)}
          />
        </Choice>
        <PrayerGradientPicker />
      </SettingsGroup>

      <SettingsGroup title="Prayer notifications">
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={[styles.rowLabel, { color: j.ink }]}>Prayer reminders</Text>
            <Text style={[styles.rowHint, { color: j.muted }]}>Off by default · scheduled on this device</Text>
          </View>
          <Switch
            accessibilityLabel="Prayer reminders"
            value={settings.notificationsEnabled}
            onValueChange={settings.setNotificationsEnabled}
            trackColor={{ true: j.accent, false: j.ringTrack }}
          />
        </View>
        {settings.notificationsEnabled ? (
          <>
            {PRAYER_NAMES.map((prayer: PrayerName, index) => (
              <View key={prayer} style={styles.switchRow}>
                <Text style={[styles.rowLabel, styles.switchText, { color: j.ink }]}>{prayer}</Text>
                <Switch
                  accessibilityLabel={`${prayer} reminder`}
                  value={settings.enabledPrayers[prayer]}
                  onValueChange={(enabled) => settings.setPrayerEnabled(prayer, enabled)}
                  trackColor={{ true: j.accent, false: j.ringTrack }}
                />
                {index < PRAYER_NAMES.length - 1 ? <View style={[styles.separator, { backgroundColor: j.cardBorder }]} /> : null}
              </View>
            ))}
            <Choice label="Reminder timing">
              <ChoicePill
                label="Reminder timing"
                options={ADVANCE_OPTIONS}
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
  gradientChoice: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  gradientRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gradientTarget: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  gradientSwatch: { width: 32, height: 32, borderRadius: 8, overflow: 'hidden' },
  gradientDefault: { width: 32, height: 32, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth },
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
