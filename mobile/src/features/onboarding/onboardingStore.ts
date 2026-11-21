import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { useReaderSettings } from '../reader/readerSettings';
import { useThemeSettings } from '../../theme/settings';

const ONBOARDING_STORAGE_KEY = '@jariya_onboarding_completed_v1';

export type GoalType = 'pages' | 'minutes';
export type OnboardingTheme = 'madinahNight' | 'limestone' | 'night';

export interface OnboardingState {
  completed: boolean;
  step: 1 | 2 | 3;
  goalType: GoalType;
  goalTarget: number;
  reciterId: number;
  theme: OnboardingTheme;
  isAudioPreviewing: boolean;
  previewReciterId: number | null;
  setStep: (step: 1 | 2 | 3) => void;
  setGoal: (type: GoalType, target: number) => void;
  setReciter: (id: number) => void;
  setTheme: (theme: OnboardingTheme) => void;
  setPreview: (reciterId: number | null) => void;
  completeOnboarding: () => Promise<void>;
  resetForTests: () => void;
}

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  completed: true, // Default to true for backward compatibility and test stability
  step: 1,
  goalType: 'pages',
  goalTarget: 4, // 1 Hizb quarter (4 pages) as balanced default
  reciterId: 7, // Mishary Rashid Alafasy
  theme: 'madinahNight', // Signature theme
  isAudioPreviewing: false,
  previewReciterId: null,

  setStep: (step) => set({ step }),

  setGoal: (goalType, goalTarget) => set({ goalType, goalTarget }),

  setReciter: (reciterId) => {
    set({ reciterId });
    useReaderSettings.getState().setReciter(reciterId);
  },

  setTheme: (theme) => {
    set({ theme });
    useThemeSettings.getState().setFamily(theme);
  },

  setPreview: (previewReciterId) =>
    set({
      previewReciterId,
      isAudioPreviewing: previewReciterId !== null,
    }),

  completeOnboarding: async () => {
    const { reciterId, theme } = get();
    useReaderSettings.getState().setReciter(reciterId);
    useThemeSettings.getState().setFamily(theme);
    set({ completed: true, isAudioPreviewing: false, previewReciterId: null });
    try {
      await AsyncStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    } catch {
      // Storage errors shouldn't block navigation
    }
  },

  resetForTests: () =>
    set({
      completed: false,
      step: 1,
      goalType: 'pages',
      goalTarget: 4,
      reciterId: 7,
      theme: 'madinahNight',
      isAudioPreviewing: false,
      previewReciterId: null,
    }),
}));
