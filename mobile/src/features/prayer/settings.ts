import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_CITY_ID } from './cities';
import { clampHsb, type HsbColour, type PrayerColourSlot, type PrayerColours } from './colours';
import {
  CALCULATION_METHOD_IDS,
  type AsrSchool,
  type CalculationMethodId,
  type HighLatitudeRuleId,
  type PrayerName,
} from './times';

export const HIJRI_ADJUSTMENTS = [-1, 0, 1] as const;
export const NOTIFICATION_ADVANCES = [0, 5, 10, 15, 30] as const;

export type PrayerSettings = {
  method: CalculationMethodId;
  asrSchool: AsrSchool;
  highLatitudeRule?: HighLatitudeRuleId;
  cityId: string;
  useDeviceLocation: boolean;
  hijriAdjustment: -1 | 0 | 1;
  adjustments?: Record<PrayerName, number>;
  notificationsEnabled: boolean;
  enabledPrayers: Record<PrayerName, boolean>;
  advanceMinutes: (typeof NOTIFICATION_ADVANCES)[number];
  colours: PrayerColours;
  setMethod: (method: CalculationMethodId) => void;
  setAsrSchool: (school: AsrSchool) => void;
  setHighLatitudeRule?: (rule: HighLatitudeRuleId) => void;
  setCity: (cityId: string) => void;
  setUseDeviceLocation: (enabled: boolean) => void;
  setHijriAdjustment: (adjustment: -1 | 0 | 1) => void;
  setPrayerAdjustment?: (prayer: PrayerName, minutes: number) => void;
  resetPrayerAdjustments?: () => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setPrayerEnabled: (prayer: PrayerName, enabled: boolean) => void;
  setAdvanceMinutes: (minutes: (typeof NOTIFICATION_ADVANCES)[number]) => void;
  setColour: (slot: PrayerColourSlot, colour: HsbColour) => void;
  resetColour: (slot: PrayerColourSlot) => void;
  resetColours: () => void;
};

export const DEFAULT_PRAYER_COLOURS: PrayerColours = { accent: null, highlight: null, text: null };
export const DEFAULT_PRAYER_ADJUSTMENTS: Record<PrayerName, number> = {
  Fajr: 0,
  Dhuhr: 0,
  Asr: 0,
  Maghrib: 0,
  Isha: 0,
};

function clampAdjustment(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(-15, Math.min(15, Math.round(val)));
}

function validatedAdjustments(value: unknown): Record<PrayerName, number> {
  if (!value || typeof value !== 'object') return { ...DEFAULT_PRAYER_ADJUSTMENTS };
  const raw = value as Partial<Record<PrayerName, unknown>>;
  return {
    Fajr: clampAdjustment(raw.Fajr),
    Dhuhr: clampAdjustment(raw.Dhuhr),
    Asr: clampAdjustment(raw.Asr),
    Maghrib: clampAdjustment(raw.Maghrib),
    Isha: clampAdjustment(raw.Isha),
  };
}

function validHsb(value: unknown): HsbColour | null {
  if (!value || typeof value !== 'object') return null;
  const { h, s, b } = value as Record<string, unknown>;
  if (
    typeof h !== 'number' || !Number.isFinite(h) || h < 0 || h > 360
    || typeof s !== 'number' || !Number.isFinite(s) || s < 0 || s > 1
    || typeof b !== 'number' || !Number.isFinite(b) || b < 0 || b > 1
  ) return null;
  return clampHsb({ h, s, b });
}

function validatedColours(value: unknown): PrayerColours {
  if (!value || typeof value !== 'object') return { ...DEFAULT_PRAYER_COLOURS };
  const saved = value as Record<PrayerColourSlot, unknown>;
  return {
    accent: validHsb(saved.accent),
    highlight: validHsb(saved.highlight),
    text: validHsb(saved.text),
  };
}

const defaultEnabledPrayers: Record<PrayerName, boolean> = {
  Fajr: true,
  Dhuhr: true,
  Asr: true,
  Maghrib: true,
  Isha: true,
};

export function mergePrayerSettings(persisted: unknown, current: PrayerSettings): PrayerSettings {
  const saved = (persisted ?? {}) as Partial<PrayerSettings>;
  const advances: readonly number[] = NOTIFICATION_ADVANCES;
  const methods: readonly string[] = CALCULATION_METHOD_IDS;
  const highLatRules: readonly string[] = ['auto', 'middle-of-the-night', 'seventh-of-the-night', 'twilight-angle'];
  const enabled = saved.enabledPrayers;
  return {
    ...current,
    method: methods.includes(saved.method ?? '') ? saved.method! : 'mwl',
    asrSchool: saved.asrSchool === 'hanafi' ? 'hanafi' : 'standard',
    ...(highLatRules.includes(saved.highLatitudeRule ?? '') ? { highLatitudeRule: saved.highLatitudeRule! } : {}),
    cityId: typeof saved.cityId === 'string' ? saved.cityId : DEFAULT_CITY_ID,
    useDeviceLocation: typeof saved.useDeviceLocation === 'boolean' ? saved.useDeviceLocation : true,
    hijriAdjustment: saved.hijriAdjustment === -1 || saved.hijriAdjustment === 1 ? saved.hijriAdjustment : 0,
    ...(saved.adjustments ? { adjustments: validatedAdjustments(saved.adjustments) } : {}),
    notificationsEnabled: saved.notificationsEnabled === true,
    enabledPrayers: {
      Fajr: typeof enabled?.Fajr === 'boolean' ? enabled.Fajr : true,
      Dhuhr: typeof enabled?.Dhuhr === 'boolean' ? enabled.Dhuhr : true,
      Asr: typeof enabled?.Asr === 'boolean' ? enabled.Asr : true,
      Maghrib: typeof enabled?.Maghrib === 'boolean' ? enabled.Maghrib : true,
      Isha: typeof enabled?.Isha === 'boolean' ? enabled.Isha : true,
    },
    advanceMinutes: advances.includes(saved.advanceMinutes ?? -1) ? saved.advanceMinutes! : 0,
    colours: validatedColours(saved.colours),
  };
}

export const usePrayerSettings = create<PrayerSettings>()(
  persist(
    (set) => ({
      method: 'mwl',
      asrSchool: 'standard',
      highLatitudeRule: 'auto',
      cityId: DEFAULT_CITY_ID,
      useDeviceLocation: true,
      hijriAdjustment: 0,
      adjustments: { ...DEFAULT_PRAYER_ADJUSTMENTS },
      notificationsEnabled: false,
      enabledPrayers: defaultEnabledPrayers,
      advanceMinutes: 0,
      colours: { ...DEFAULT_PRAYER_COLOURS },
      setMethod: (method) => set({ method }),
      setAsrSchool: (asrSchool) => set({ asrSchool }),
      setHighLatitudeRule: (highLatitudeRule) => set({ highLatitudeRule }),
      setCity: (cityId) => set({ cityId, useDeviceLocation: false }),
      setUseDeviceLocation: (useDeviceLocation) => set({ useDeviceLocation }),
      setHijriAdjustment: (hijriAdjustment) => set({ hijriAdjustment }),
      setPrayerAdjustment: (prayer, minutes) =>
        set((state) => ({
          adjustments: {
            ...(state.adjustments ?? DEFAULT_PRAYER_ADJUSTMENTS),
            [prayer]: clampAdjustment(minutes),
          },
        })),
      resetPrayerAdjustments: () => set({ adjustments: { ...DEFAULT_PRAYER_ADJUSTMENTS } }),
      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
      setPrayerEnabled: (prayer, enabled) => set((state) => ({ enabledPrayers: { ...state.enabledPrayers, [prayer]: enabled } })),
      setAdvanceMinutes: (advanceMinutes) => set({ advanceMinutes }),
      setColour: (slot, colour) => set((state) => ({
        colours: { ...state.colours, [slot]: clampHsb(colour) },
      })),
      resetColour: (slot) => set((state) => ({
        colours: { ...state.colours, [slot]: null },
      })),
      resetColours: () => set({ colours: { ...DEFAULT_PRAYER_COLOURS } }),
    }),
    {
      name: 'jariya.prayer',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ method, asrSchool, highLatitudeRule, cityId, useDeviceLocation, hijriAdjustment, adjustments, notificationsEnabled, enabledPrayers, advanceMinutes, colours }) => ({
        method,
        asrSchool,
        highLatitudeRule,
        cityId,
        useDeviceLocation,
        hijriAdjustment,
        adjustments,
        notificationsEnabled,
        enabledPrayers,
        advanceMinutes,
        colours,
      }),
      merge: (persisted, current) => mergePrayerSettings(persisted, current),
    },
  ),
);
