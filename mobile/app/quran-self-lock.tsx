// Quran Lock on the Learner's own iPhone (Apple Screen Time). Reached from Settings.
// Android Child Devices keep the parent screen in app/quran-lock.tsx.
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';
import { useActiveLearnerId, useDailyPortion } from '../src/api/queries';
import { copy } from '../src/copy';
import {
  START_STEP_MINUTES,
  formatStart,
  pickedSummary,
  statusLine,
  useSelfLock,
  type TurnOnStep,
} from '../src/features/quranLock/self/useSelfLock';
import { isSelfLockAvailable } from '../src/native/quranSelfLock';
import { router } from '../src/navigation/router';
import { NativeOnly } from '../src/platform/NativeOnly';
import { useJariya } from '../src/theme/theme';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { Glass } from '../src/ui/Glass';
import { LargeTitle } from '../src/ui/LargeTitle';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

function Button({
  title,
  onPress,
  disabled,
  quiet,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, quiet ? styles.quiet : { backgroundColor: j.buttonFill }, disabled && { opacity: 0.5 }]}
    >
      <Text style={[styles.buttonText, { color: quiet ? j.accent : j.buttonInk }]}>{title}</Text>
    </Pressable>
  );
}

function Back() {
  const j = useJariya();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={leave} style={styles.back}>
      <Text style={[styles.buttonText, { color: j.accent }]}>{`‹ ${copy.readerBack}`}</Text>
    </Pressable>
  );
}

function StepButton({
  label,
  glyph,
  onPress,
  disabled,
}: {
  label: string;
  glyph: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.step, { borderColor: j.outline }, disabled && { opacity: 0.5 }]}
    >
      <Text style={[styles.stepGlyph, { color: j.accent }]}>{glyph}</Text>
    </Pressable>
  );
}

/** The message a turn-on step leaves on screen; null when there is nothing to say. */
function stepMessage(step: TurnOnStep | null): string | null {
  if (step === 'denied') return copy.quranSelfLockDenied;
  if (step === 'needsPortion') return copy.quranSelfLockNeedsPortion;
  if (step === 'jariyaRetry') return copy.quranSelfLockJariyaRetry;
  if (step === 'noApps') return copy.quranSelfLockPickApps;
  return null;
}

export function QuranSelfLockScreen() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const portion = useDailyPortion(learnerId);
  const hasDailyPortion = !!portion.data?.settings;
  const lock = useSelfLock(learnerId, hasDailyPortion);
  const [step, setStep] = useState<TurnOnStep | null>(null);

  if (!isSelfLockAvailable()) {
    return (
      <LargeTitle title={copy.quranLockTitle} top={<Back />}>
        <View style={styles.stack}>
          <Glass style={styles.card}>
            <Text style={[styles.body, { color: j.ink }]}>{copy.quranLockUnsupported}</Text>
          </Glass>
        </View>
      </LargeTitle>
    );
  }

  const s = lock.state;
  const enabled = s?.enabled === true;
  const revoked = enabled && s?.authorization !== 'approved';
  // One lock per phone: if another profile on it turned the lock on, this one can only look.
  const foreign = enabled && !!lock.owner && lock.owner !== learnerId;
  const askingJariya = step === 'jariya' || step === 'jariyaRetry';
  const message = stepMessage(step);

  const begin = async () => {
    setStep(await lock.turnOn());
  };
  const pickJariya = async () => {
    setStep(await lock.chooseJariya());
  };
  const chooseApps = async () => {
    setStep((await lock.chooseApps()) ?? null);
  };
  const confirmOff = () =>
    Alert.alert(copy.quranSelfLockTurnOffTitle, copy.quranSelfLockTurnOffBody, [
      { text: copy.cancel, style: 'cancel' },
      {
        text: copy.quranSelfLockTurnOff,
        style: 'destructive',
        onPress: () => {
          setStep(null);
          void lock.turnOff();
        },
      },
    ]);

  const noPortion = portion.data && !hasDailyPortion;
  const switchDisabled = lock.busy || foreign || (!enabled && (!learnerId || !hasDailyPortion));

  return (
    <LargeTitle title={copy.quranLockTitle} top={<Back />}>
      <View style={styles.stack}>
        <Text style={[styles.note, { color: j.soft }]}>{copy.quranSelfLockIntro}</Text>

        {foreign ? (
          <Glass style={styles.card}>
            <Text style={[styles.body, { color: j.ink }]}>{copy.quranSelfLockOtherProfile}</Text>
          </Glass>
        ) : null}

        {noPortion && !enabled ? (
          <Glass style={styles.card}>
            <Text style={[styles.body, { color: j.ink }]}>{copy.quranSelfLockNeedsPortion}</Text>
            <Button
              title={copy.quranSelfLockSetPortion}
              onPress={() => router.push({ pathname: '/family/daily-goal', params: { id: learnerId ?? '' } })}
            />
          </Glass>
        ) : null}

        <Glass style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.title, { color: j.ink, flex: 1 }]}>{copy.quranSelfLockToggle}</Text>
            <Switch
              accessibilityLabel={copy.quranSelfLockToggle}
              value={enabled}
              disabled={switchDisabled}
              accessibilityState={{ disabled: switchDisabled, checked: enabled }}
              onValueChange={(on) => (on ? void begin() : confirmOff())}
              trackColor={{ true: j.accent, false: j.ringTrack }}
            />
          </View>
          {enabled && s && !revoked ? (
            <Text accessibilityLiveRegion="polite" style={[styles.note, { color: j.soft }]}>
              {statusLine(s)}
            </Text>
          ) : null}
          {enabled && s?.scheduleError ? (
            <Text style={[styles.note, { color: j.error }]}>{copy.quranSelfLockScheduleError}</Text>
          ) : null}
          {message ? <Text style={[styles.note, { color: j.error }]}>{message}</Text> : null}
        </Glass>

        {askingJariya ? (
          <Glass style={styles.card}>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {copy.quranSelfLockJariyaTitle}
            </Text>
            <Text style={[styles.note, { color: j.soft }]}>{copy.quranSelfLockJariyaBody}</Text>
            <Button title={copy.quranSelfLockNext} disabled={lock.busy} onPress={() => void pickJariya()} />
          </Glass>
        ) : null}

        {revoked ? (
          <Glass style={styles.card}>
            <Text style={[styles.body, { color: j.ink }]}>{copy.quranSelfLockRevoked}</Text>
            <Button title={copy.quranSelfLockTurnOnAgain} disabled={lock.busy || foreign} onPress={() => void begin()} />
          </Glass>
        ) : null}

        {enabled && s && !revoked ? (
          <>
            <Glass style={styles.card}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: j.soft }]}>{copy.quranSelfLockApps}</Text>
                  <Text style={[styles.body, { color: j.ink }]}>{pickedSummary(s)}</Text>
                </View>
                <Button
                  quiet
                  title={copy.quranSelfLockPickApps}
                  disabled={lock.busy || foreign}
                  onPress={() => void chooseApps()}
                />
              </View>
            </Glass>

            <Glass style={styles.card}>
              <Text style={[styles.label, { color: j.soft }]}>{copy.quranSelfLockStart}</Text>
              <View style={styles.timeRow}>
                <StepButton
                  label={`${copy.quranSelfLockStart}, ${copy.quranSelfLockEarlier}`}
                  glyph="−"
                  disabled={lock.busy || foreign || s.startMinutes <= 0}
                  onPress={() => void lock.setStart(s.startMinutes - START_STEP_MINUTES)}
                />
                <Text style={[styles.time, { color: j.ink }]}>{formatStart(s.startMinutes)}</Text>
                <StepButton
                  label={`${copy.quranSelfLockStart}, ${copy.quranSelfLockLater}`}
                  glyph="+"
                  disabled={lock.busy || foreign}
                  onPress={() => void lock.setStart(s.startMinutes + START_STEP_MINUTES)}
                />
              </View>
            </Glass>

            <Glass style={styles.card}>
              <Text style={[styles.note, { color: j.soft }]}>{copy.quranSelfLockEarly}</Text>
              <Text style={[styles.body, { color: j.ink }]}>{copy.quranSelfLockUnlocksLeft(s.unlocksLeft)}</Text>
              <Text style={[styles.note, { color: j.soft }]}>{copy.quranSelfLockCalls}</Text>
            </Glass>
          </>
        ) : null}
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14, paddingTop: 4, paddingBottom: 40, paddingHorizontal: 20 },
  card: { padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  body: { fontFamily: 'Inter-Medium', fontSize: 16 },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  label: { fontFamily: 'Inter-Medium', fontSize: 13 },
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  quiet: { minHeight: 44 },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  time: { fontFamily: 'Inter-SemiBold', fontSize: 20, minWidth: 72, textAlign: 'center' },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepGlyph: { fontFamily: 'Inter-SemiBold', fontSize: 22 },
});

/** Browser build: the "this is in the Jariya app" card (src/platform/webPolicy). Phones: the screen. */
export default function QuranSelfLockRoute() {
  return (
    <NativeOnly feature="quranLock">
      <QuranSelfLockScreen />
    </NativeOnly>
  );
}
