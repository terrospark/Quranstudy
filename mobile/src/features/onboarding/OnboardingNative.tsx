import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { scale, type as fontType } from '../../theme/type';
import { haptics } from '../../haptics';
import { Icon } from '../../ui/icons';
import { useReciters } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { MiniMushafPage } from './MiniMushafPage';
import {
  useOnboardingStore,
  type GoalType,
  type OnboardingTheme,
} from './onboardingStore';

const PAGE_PRESETS = [1, 2, 4, 10, 20];
const MINUTE_PRESETS = [5, 10, 15, 20, 30];

const SAMPLE_RECITERS = [
  { id: 7, name: 'Mishari Rashid Alafasy', style: 'Classic Murattal', audio: 'https://everyayah.com/data/Alafasy_128kbps/001001.mp3' },
  { id: 2, name: 'AbdulBaset AbdulSamad', style: 'Murattal', audio: 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/001001.mp3' },
  { id: 4, name: 'Mahmoud Khalil Al-Husary', style: 'Master Teacher', audio: 'https://everyayah.com/data/Husary_128kbps/001001.mp3' },
  { id: 10, name: 'Muhammad Siddiq Al-Minshawi', style: 'Soulful & Reverent', audio: 'https://everyayah.com/data/Minshawy_Murattal_128kbps/001001.mp3' },
];

const THEME_OPTIONS: { id: OnboardingTheme; name: string; tag: string; description: string }[] = [
  {
    id: 'madinahNight',
    name: 'Madinah Night',
    tag: 'Signature',
    description: 'Dark emerald & gold illumination. Calibrated for low eye strain.',
  },
  {
    id: 'limestone',
    name: 'Limestone',
    tag: 'Daylight',
    description: 'Cool natural stone with warm paper. High reverence daylight reading.',
  },
  {
    id: 'night',
    name: 'Night',
    tag: 'Neutral',
    description: 'Pure neutral slate dark mode for quiet late night sessions.',
  },
];

export const OnboardingNative = memo(function OnboardingNative() {
  const j = useJariya();
  const step = useOnboardingStore((s) => s.step);
  const setStep = useOnboardingStore((s) => s.setStep);
  const goalType = useOnboardingStore((s) => s.goalType);
  const goalTarget = useOnboardingStore((s) => s.goalTarget);
  const setGoal = useOnboardingStore((s) => s.setGoal);
  const reciterId = useOnboardingStore((s) => s.reciterId);
  const setReciter = useOnboardingStore((s) => s.setReciter);
  const theme = useOnboardingStore((s) => s.theme);
  const setTheme = useOnboardingStore((s) => s.setTheme);
  const completeOnboarding = useOnboardingStore((s) => s.completeOnboarding);

  const [previewingId, setPreviewingId] = useState<number | null>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clean up audio preview on unmount
  useEffect(() => {
    return () => {
      if (previewTimer.current) clearTimeout(previewTimer.current);
      usePlayer.getState().stop();
    };
  }, []);

  const stopPreview = useCallback(() => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewTimer.current = null;
    setPreviewingId(null);
    usePlayer.getState().stop();
  }, []);

  const togglePreview = useCallback((id: number, audioUrl: string) => {
    void haptics.select();
    if (previewingId === id) {
      stopPreview();
      return;
    }
    stopPreview();
    setPreviewingId(id);
    void usePlayer.getState().playWord(audioUrl);
    // 5-second preview timer
    previewTimer.current = setTimeout(() => {
      stopPreview();
    }, 5000);
  }, [previewingId, stopPreview]);

  const handleFinish = useCallback(async () => {
    void haptics.success();
    stopPreview();
    await completeOnboarding();
    router.replace('/reader/1?page=1');
  }, [completeOnboarding, stopPreview]);

  // Step 1: Daily Goal
  const renderStep1 = () => {
    const isPages = goalType === 'pages';
    const presets = isPages ? PAGE_PRESETS : MINUTE_PRESETS;
    const unitLabel = isPages
      ? (goalTarget === 1 ? 'page / day' : 'pages / day')
      : 'minutes / day';
    const minVal = isPages ? 1 : 3;
    const maxVal = isPages ? 50 : 120;
    const stepVal = isPages ? 1 : 5;

    return (
      <View style={styles.stepContainer}>
        <View style={styles.headerBlock}>
          <Text style={[styles.kicker, { color: j.madinah }]}>STEP 1 OF 3</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
            Set Your Daily Goal
          </Text>
          <Text style={[styles.subtitle, { color: j.quiet }]}>
            Consistency over intensity. A small, steadfast portion outlasts ambitious sprints.
          </Text>
        </View>

        {/* Goal Type Switcher */}
        <View style={[styles.typeSwitcher, { backgroundColor: j.page, borderColor: j.hairline }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Count by pages"
            onPress={() => {
              void haptics.select();
              setGoal('pages', 4);
            }}
            style={[
              styles.typeTab,
              isPages && { backgroundColor: j.madinah },
            ]}
          >
            <Text style={[styles.typeTabText, { color: isPages ? j.buttonInk : j.ink }]}>
              Pages
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Count by minutes"
            onPress={() => {
              void haptics.select();
              setGoal('minutes', 15);
            }}
            style={[
              styles.typeTab,
              !isPages && { backgroundColor: j.madinah },
            ]}
          >
            <Text style={[styles.typeTabText, { color: !isPages ? j.buttonInk : j.ink }]}>
              Minutes
            </Text>
          </Pressable>
        </View>

        {/* Stepper Card */}
        <View style={[styles.stepperCard, { backgroundColor: j.page, borderColor: j.hairline }]}>
          <View style={styles.stepperDisplay}>
            <Text style={[styles.stepperNumber, { color: j.ink }]}>{goalTarget}</Text>
            <Text style={[styles.stepperUnit, { color: j.quiet }]}>{unitLabel}</Text>
          </View>

          <View style={styles.stepperControls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease goal"
              disabled={goalTarget <= minVal}
              onPress={() => {
                void haptics.tick();
                setGoal(goalType, Math.max(minVal, goalTarget - stepVal));
              }}
              style={[
                styles.stepBtn,
                { borderColor: j.hairline, opacity: goalTarget <= minVal ? 0.3 : 1 },
              ]}
            >
              <Text style={[styles.stepBtnText, { color: j.ink }]}>−</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Increase goal"
              disabled={goalTarget >= maxVal}
              onPress={() => {
                void haptics.tick();
                setGoal(goalType, Math.min(maxVal, goalTarget + stepVal));
              }}
              style={[
                styles.stepBtn,
                { borderColor: j.hairline, opacity: goalTarget >= maxVal ? 0.3 : 1 },
              ]}
            >
              <Text style={[styles.stepBtnText, { color: j.ink }]}>+</Text>
            </Pressable>
          </View>
        </View>

        {/* Presets */}
        <View style={styles.presetsRow}>
          {presets.map((p) => {
            const active = goalTarget === p;
            return (
              <Pressable
                key={p}
                accessibilityRole="button"
                accessibilityLabel={`Set goal to ${p}`}
                onPress={() => {
                  void haptics.select();
                  setGoal(goalType, p);
                }}
                style={[
                  styles.presetChip,
                  { borderColor: active ? j.madinah : j.hairline },
                  active && { backgroundColor: `${j.madinah}1F` },
                ]}
              >
                <Text
                  style={[
                    styles.presetText,
                    { color: active ? j.madinah : j.ink },
                  ]}
                >
                  {p}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Primary Action Button */}
        <View style={styles.bottomAction}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue to Reciter"
            onPress={() => {
              void haptics.select();
              setStep(2);
            }}
            style={[styles.primaryButton, { backgroundColor: j.madinah }]}
          >
            <Text style={[styles.primaryButtonText, { color: j.buttonInk }]}>
              Continue to Reciter
            </Text>
          </Pressable>
        </View>
      </View>
    );
  };

  // Step 2: Reciter with 5-Second Preview
  const renderStep2 = () => {
    return (
      <View style={styles.stepContainer}>
        <View style={styles.headerBlock}>
          <Text style={[styles.kicker, { color: j.madinah }]}>STEP 2 OF 3</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
            Choose Your Reciter
          </Text>
          <Text style={[styles.subtitle, { color: j.quiet }]}>
            Listen to a 5-second preview to find the voice that brings presence to your recitation.
          </Text>
        </View>

        {/* Reciters List */}
        <View style={styles.reciterList}>
          {SAMPLE_RECITERS.map((r) => {
            const selected = r.id === reciterId;
            const isPreviewing = previewingId === r.id;

            return (
              <View
                key={r.id}
                style={[
                  styles.reciterCard,
                  {
                    backgroundColor: j.page,
                    borderColor: selected ? j.madinah : j.hairline,
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={r.name}
                  onPress={() => {
                    void haptics.select();
                    setReciter(r.id);
                  }}
                  style={styles.reciterMain}
                >
                  <View style={styles.radioCircle}>
                    {selected && <View style={[styles.radioDot, { backgroundColor: j.madinah }]} />}
                  </View>
                  <View style={styles.reciterMeta}>
                    <Text style={[styles.reciterName, { color: j.ink }]}>{r.name}</Text>
                    <Text style={[styles.reciterStyle, { color: j.quiet }]}>{r.style}</Text>
                  </View>
                </Pressable>

                {/* 5-Second Audio Preview Button */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isPreviewing ? 'Stop preview' : `Preview ${r.name} for 5 seconds`}
                  onPress={() => togglePreview(r.id, r.audio)}
                  style={[
                    styles.previewBtn,
                    {
                      borderColor: isPreviewing ? j.madinah : j.hairline,
                      backgroundColor: isPreviewing ? `${j.madinah}1F` : 'transparent',
                    },
                  ]}
                >
                  <Icon
                    name={isPreviewing ? 'pause' : 'sound'}
                    color={isPreviewing ? j.madinah : j.ink}
                    size={16}
                  />
                  <Text
                    style={[
                      styles.previewBtnText,
                      { color: isPreviewing ? j.madinah : j.ink },
                    ]}
                  >
                    {isPreviewing ? 'Playing 5s...' : '5s Preview'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Navigation Actions */}
        <View style={styles.stepNavigation}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to daily goal"
            onPress={() => {
              void haptics.select();
              stopPreview();
              setStep(1);
            }}
            style={[styles.backButton, { borderColor: j.hairline }]}
          >
            <Text style={[styles.backButtonText, { color: j.ink }]}>Back</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue to Atmosphere"
            onPress={() => {
              void haptics.select();
              stopPreview();
              setStep(3);
            }}
            style={[styles.primaryButton, { backgroundColor: j.madinah, flex: 2 }]}
          >
            <Text style={[styles.primaryButtonText, { color: j.buttonInk }]}>
              Continue to Atmosphere
            </Text>
          </Pressable>
        </View>
      </View>
    );
  };

  // Step 3: Theme Preview & Real Mushaf Page
  const renderStep3 = () => {
    return (
      <View style={styles.stepContainer}>
        <View style={styles.headerBlock}>
          <Text style={[styles.kicker, { color: j.madinah }]}>STEP 3 OF 3</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
            Choose Atmosphere
          </Text>
          <Text style={[styles.subtitle, { color: j.quiet }]}>
            Live preview of how your Mushaf appears in the hand.
          </Text>
        </View>

        {/* Real Miniature Mushaf Page Preview */}
        <View style={styles.previewContainer}>
          <MiniMushafPage theme={theme} />
        </View>

        {/* Theme Selectors */}
        <View style={styles.themeCards}>
          {THEME_OPTIONS.map((t) => {
            const active = theme === t.id;
            return (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                accessibilityLabel={`Select ${t.name} theme`}
                onPress={() => {
                  void haptics.select();
                  setTheme(t.id);
                }}
                style={[
                  styles.themeCard,
                  {
                    backgroundColor: j.page,
                    borderColor: active ? j.madinah : j.hairline,
                  },
                  active && { borderWidth: 2 },
                ]}
              >
                <View style={styles.themeHeader}>
                  <Text style={[styles.themeName, { color: j.ink }]}>{t.name}</Text>
                  <View
                    style={[
                      styles.tagBadge,
                      {
                        backgroundColor: t.id === 'madinahNight' ? `${j.illumination}25` : `${j.madinah}15`,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tagText,
                        {
                          color: t.id === 'madinahNight' ? j.illumination : j.madinah,
                        },
                      ]}
                    >
                      {t.tag}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.themeDesc, { color: j.quiet }]}>{t.description}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Final Launch Action */}
        <View style={styles.stepNavigation}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to reciter"
            onPress={() => {
              void haptics.select();
              setStep(2);
            }}
            style={[styles.backButton, { borderColor: j.hairline }]}
          >
            <Text style={[styles.backButtonText, { color: j.ink }]}>Back</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Begin Reading Page 1"
            onPress={handleFinish}
            style={[styles.primaryButton, { backgroundColor: j.madinah, flex: 2 }]}
          >
            <Text style={[styles.primaryButtonText, { color: j.buttonInk }]}>
              Begin Reading (Page 1)
            </Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: j.bg }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 40,
  },
  stepContainer: { gap: 20 },
  headerBlock: { gap: 6, alignItems: 'center' },
  kicker: {
    fontFamily: fontType.uiSemiBold,
    fontSize: 12,
    letterSpacing: 1.2,
  },
  title: {
    fontFamily: fontType.display,
    fontSize: 28,
    lineHeight: 34,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fontType.ui,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 340,
  },
  typeSwitcher: {
    flexDirection: 'row',
    borderRadius: 24,
    borderWidth: 1,
    padding: 4,
    alignSelf: 'center',
    width: 240,
  },
  typeTab: {
    flex: 1,
    height: 38,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeTabText: {
    fontFamily: fontType.uiSemiBold,
    fontSize: 14,
  },
  stepperCard: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 16,
  },
  stepperDisplay: {
    alignItems: 'center',
    gap: 2,
  },
  stepperNumber: {
    fontFamily: fontType.display,
    fontSize: 64,
    lineHeight: 70,
  },
  stepperUnit: {
    fontFamily: fontType.uiMedium,
    fontSize: 16,
  },
  stepperControls: {
    flexDirection: 'row',
    gap: 24,
  },
  stepBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 26,
    lineHeight: 28,
  },
  presetsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  presetChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  presetText: {
    fontFamily: fontType.uiSemiBold,
    fontSize: 14,
  },
  reciterList: {
    gap: 12,
  },
  reciterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  reciterMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#888',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  reciterMeta: {
    flex: 1,
    gap: 2,
  },
  reciterName: {
    fontFamily: fontType.uiSemiBold,
    fontSize: 16,
  },
  reciterStyle: {
    fontFamily: fontType.ui,
    fontSize: 13,
  },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  previewBtnText: {
    fontFamily: fontType.uiMedium,
    fontSize: 12,
  },
  previewContainer: {
    marginVertical: 4,
    alignItems: 'center',
  },
  themeCards: {
    gap: 10,
  },
  themeCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  themeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  themeName: {
    fontFamily: fontType.uiSemiBold,
    fontSize: 16,
  },
  tagBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  tagText: {
    fontFamily: fontType.uiSemiBold,
    fontSize: 11,
  },
  themeDesc: {
    fontFamily: fontType.ui,
    fontSize: 13,
    lineHeight: 18,
  },
  bottomAction: {
    marginTop: 8,
  },
  stepNavigation: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  backButton: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonText: {
    fontFamily: fontType.uiSemiBold,
    fontSize: 16,
  },
  primaryButton: {
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontFamily: fontType.uiSemiBold,
    fontSize: 16,
  },
});
