import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { PIN_RE } from '../../../api/childLink';
import { ApiError } from '../../../api/errors';
import { config } from '../../../config';
import {
  TIME_RE,
  useQuranLock,
  useStartOverride,
  useUpdateQuranLock,
  verifyParentPin,
  type QuranLockChanges,
} from '../../../api/quranLock';
import { copy } from '../../../copy';
import { router } from '../../../navigation/router';
import { quranSelfLockNative, type SelfLockNativeState } from '../../../native/quranSelfLock';
import { pinFieldProps } from '../../../platform/pinField';
import { useChildDevice } from '../../../state/childDevice';
import { useJariya } from '../../../theme/theme';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../../ui/AccessibleTextInput';
import { Glass } from '../../../ui/Glass';
import { LargeTitle } from '../../../ui/LargeTitle';
import { START_STEP_MINUTES, formatStart, pickedSummary } from '../self/useSelfLock';
import { useChildAppearance } from './appearance';
import { friendlyLockError } from './friendlyError';
import { adoptChildLock, syncChildLock } from './syncChild';
import { useChildLockSetup, type SetupError } from './useChildLockSetup';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/** The Parent PIN stays accepted for this long without a change; then the controls close again. */
const OPEN_FOR_MS = 2 * 60 * 1000;

const setupErrorText = (): Record<SetupError, string> => ({
  needs_pin: copy.quranLockPinNeeded,
  wrong_pin: copy.quranChildWrongPin,
  locked: copy.quranChildPinLocked,
  denied: copy.quranChildDenied,
  cancelled: copy.quranChildDenied,
  conflict: copy.quranChildConflict,
  jariya: copy.quranSelfLockJariyaRetry,
  goal: copy.quranLockGoalNeeded,
  consent: copy.quranLockNoConsent,
  no_apps: copy.quranChildNoAppsChosen,
  generic: copy.quranLockGeneric,
});

function Button({ title, onPress, disabled, quiet }: { title: string; onPress: () => void; disabled?: boolean; quiet?: boolean }) {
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

function PinField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const j = useJariya();
  return (
    <TextInput
      accessibilityLabel={copy.quranChildPinLabel}
      placeholder={copy.quranChildPinLabel}
      placeholderTextColor={j.muted}
      keyboardType="number-pad"
      secureTextEntry
      {...pinFieldProps}
      maxLength={6}
      value={value}
      onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 6))}
      style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
    />
  );
}

function Stepper({ minutes, disabled, onChange }: { minutes: number; disabled?: boolean; onChange: (m: number) => void }) {
  const j = useJariya();
  return (
    <View style={styles.timeRow}>
      <Button
        quiet
        title={`${copy.quranSelfLockStart}, ${copy.quranSelfLockEarlier}`}
        disabled={disabled || minutes <= 0}
        onPress={() => onChange(minutes - START_STEP_MINUTES)}
      />
      <Text style={[styles.time, { color: j.ink }]}>{formatStart(minutes)}</Text>
      <Button
        quiet
        title={`${copy.quranSelfLockStart}, ${copy.quranSelfLockLater}`}
        disabled={disabled}
        onPress={() => onChange(minutes + START_STEP_MINUTES)}
      />
    </View>
  );
}

/** First-time setup on the child's iPhone: a Parent types their PIN, then each step in turn. */
function SetupPanel({ learnerId, firm }: { learnerId: string; firm?: boolean }) {
  const j = useJariya();
  const setup = useChildLockSetup(learnerId, { firm });
  const [pin, setPin] = useState('');
  const { step, busy, error } = setup;

  return (
    <Glass style={styles.card}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
        {step === 'disclosure' ? copy.quranChildDisclosureTitle : copy.quranChildSetupTitle}
      </Text>
      {error && (
        <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>
          {setupErrorText()[error]}
        </Text>
      )}
      {step === 'pin' && (
        <>
          <PinField value={pin} onChange={setPin} />
          <Button
            title={copy.quranSelfLockNext}
            disabled={!PIN_RE.test(pin) || busy}
            onPress={() => {
              void setup.begin(pin);
              setPin('');
            }}
          />
        </>
      )}
      {step === 'disclosure' && (
        <>
          {copy.quranChildDisclosure.map((line) => (
            <Text key={line} style={[styles.note, { color: j.ink }]}>{line}</Text>
          ))}
          <Button title={copy.quranChildAgree} onPress={setup.agree} />
        </>
      )}
      {step === 'permission' && (
        <>
          {setup.softOffer && (
            <>
              {setup.softOffer === 'not_child' ? (
                <>
                  <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranChildNotChildTitle}</Text>
                  <Text style={[styles.note, { color: j.soft }]}>{copy.quranChildNotChildBody}</Text>
                </>
              ) : (
                <Text style={[styles.note, { color: j.soft }]}>
                  {setup.softOffer === 'conflict' ? copy.quranChildConflict : copy.quranChildDenied}
                </Text>
              )}
              <Button title={copy.quranChildUseSoft} disabled={busy} onPress={() => void setup.chooseSoft()} />
            </>
          )}
          <Text style={[styles.note, { color: j.soft }]}>{copy.quranChildPermissionBody}</Text>
          <Button
            quiet={!!setup.softOffer}
            title={copy.quranChildPermissionTitle}
            disabled={busy}
            onPress={() => void setup.askPermission()}
          />
        </>
      )}
      {step === 'apps' && <Button title={copy.quranChildPickApps} disabled={busy} onPress={() => void setup.chooseApps()} />}
      {step === 'jariya' && (
        <>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranSelfLockJariyaTitle}</Text>
          <Text style={[styles.note, { color: j.soft }]}>{copy.quranSelfLockJariyaBody}</Text>
          <Button title={copy.quranSelfLockNext} disabled={busy} onPress={() => void setup.chooseJariya()} />
        </>
      )}
      {(step === 'start' || step === 'saving') && (
        <>
          <Text style={[styles.label, { color: j.soft }]}>{copy.quranSelfLockStart}</Text>
          <Stepper minutes={setup.startMinutes} disabled={busy} onChange={setup.setStart} />
          <Button title={copy.quranChildTurnOn} disabled={busy} onPress={() => void setup.finish()} />
        </>
      )}
      {step !== 'pin' && step !== 'done' && (
        <Button quiet title={copy.cancel} disabled={busy} onPress={() => void setup.cancel()} />
      )}
    </Glass>
  );
}

/** `firm` is for tests; the screen follows FIRM_LOCK_ENABLED when it is left out. */
export function ChildLockScreen({ firm }: { firm?: boolean } = {}) {
  const j = useJariya();
  const learnerId = useChildDevice((s) => s.learnerId);
  const lock = useQuranLock(learnerId);
  const update = useUpdateQuranLock(learnerId);
  const override = useStartOverride(learnerId);
  const appearance = useChildAppearance();
  const [native, setNative] = useState<SelfLockNativeState | null>(null);
  const [started, setStarted] = useState(false);
  // The Parent PIN lives only in this component's state for this visit: never stored, never logged.
  const [pin, setPin] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disclosing, setDisclosing] = useState(false);
  // Bumped by every change made while the controls are open, so the two minutes start over.
  const [activity, setActivity] = useState(0);
  const touch = () => setActivity((n) => n + 1);

  // The Parent PIN is only good for a visit: shut the controls and forget the PIN.
  const shutControls = useCallback(() => {
    setPin('');
    setUnlocked(false);
    setDisclosing(false);
  }, []);

  const refresh = useCallback(() => {
    quranSelfLockNative.state().then(setNative, () => setNative(null));
  }, []);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
      // Handing the phone back, or a call or the app switcher, must not leave the Parent's controls open.
      else shutControls();
    });
    return () => sub.remove();
  }, [refresh, shutControls]);

  // And not for ever either: two minutes with no change and they close.
  useEffect(() => {
    if (!unlocked) return;
    const timer = setTimeout(shutControls, OPEN_FOR_MS);
    return () => clearTimeout(timer);
  }, [unlocked, activity, shutControls]);

  // Before any setup the server has to hear that this is an iPhone (a phone paired before platforms
  // existed cannot be set up otherwise); a lock the server holds for this phone is taken over.
  useEffect(() => {
    if (!learnerId) return;
    void (async () => {
      await adoptChildLock(learnerId, { appearance: await appearance() });
      refresh();
    })().catch(() => undefined);
  }, [learnerId, appearance, refresh]);

  const data = lock.data;
  const busy = update.isPending || override.isPending || verifying;
  const hasSelection = !!native && native.apps + native.categories + native.websites > 0;
  // Apps picked but no strength on the server means the set-up was left half-way: run it again.
  const notSetUp = !!data && !data.enabled && (!hasSelection || !data.iosStrength);
  const strength = data?.iosStrength ?? (native?.authorizationMember === 'child' ? 'firm' : 'soft');
  const strengthLabel = strength === 'firm' ? copy.quranLockStrengthFirm : copy.quranLockStrengthSoft;
  const revoked = !!data?.enabled && !!native && native.authorization !== 'approved';

  const resync = async () => {
    if (!learnerId) return;
    await syncChildLock(learnerId, { appearance: await appearance() }).catch(() => undefined);
    refresh();
  };

  const lockOut = (e: unknown) => {
    setError(friendlyLockError(e));
    setDisclosing(false);
    // The server checks the PIN: a wrong one, or a lock-out, puts the controls back to read-only.
    if (e instanceof ApiError && (e.code === 'wrong_pin' || e.code === 'locked' || e.status === 429)) {
      shutControls();
    }
  };

  // The server checks the Parent PIN (and counts wrong tries) before any control opens: a child must
  // not get past this by typing six digits.
  const unlock = () => {
    if (verifying) return;
    setError(null);
    setVerifying(true);
    verifyParentPin(pin).then(
      () => {
        setVerifying(false);
        setUnlocked(true);
      },
      (e) => {
        setVerifying(false);
        lockOut(e);
      },
    );
  };

  const change = (changes: QuranLockChanges, after?: () => void) => {
    setError(null);
    touch();
    update.mutate(
      { ...changes, parentPin: pin },
      {
        onSuccess: () => {
          after?.();
          void resync();
        },
        onError: lockOut,
      },
    );
  };

  const openFor = (minutes: number) => {
    setError(null);
    touch();
    override.mutate({ minutes, parentPin: pin }, { onSuccess: () => void resync(), onError: lockOut });
  };

  const changeApps = async () => {
    if (!unlocked) return;
    setError(null);
    const picked = await quranSelfLockNative.pickApps({ title: copy.quranSelfLockPickApps, done: copy.done, cancel: copy.cancel });
    touch();
    if (!picked) return;
    // Done with nothing chosen answers all zeros: say so rather than syncing a lock that blocks nothing.
    if (picked.apps + picked.categories + picked.websites === 0) {
      setError(copy.quranChildNoAppsChosen);
      return;
    }
    setError(null);
    await resync();
  };

  const restore = async () => {
    const r = await quranSelfLockNative.requestAuthorization(native?.authorizationMember ?? 'individual');
    if (r === 'approved') await resync();
    else refresh();
  };

  const Back = (
    <Pressable accessibilityRole="button" accessibilityLabel={copy.quranLockParentBack} onPress={leave} style={styles.back}>
      <Text style={[styles.buttonText, { color: j.accent }]}>{`‹ ${copy.quranLockParentBack}`}</Text>
    </Pressable>
  );

  return (
    <LargeTitle title={copy.quranLockTitle} top={Back}>
      <View style={styles.stack}>
        <Text style={[styles.note, { color: j.soft }]}>{copy.quranChildIntro}</Text>

        {error && (
          <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>
            {error}
          </Text>
        )}

        {revoked && (
          <Glass style={styles.card}>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranChildRevokedTitle}</Text>
            <Text style={[styles.note, { color: j.soft }]}>{copy.quranChildRevokedBody}</Text>
            <Button title={copy.quranChildRestore} onPress={() => void restore()} />
          </Glass>
        )}

        {lock.isError && !data ? (
          <>
            <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{friendlyLockError(lock.error)}</Text>
            <Button title={copy.retry} onPress={() => void lock.refetch()} />
          </>
        ) : !data ? (
          <Text style={[styles.note, { color: j.soft }]}>{copy.readLoading}</Text>
        ) : notSetUp && learnerId ? (
          started ? (
            <SetupPanel learnerId={learnerId} firm={firm} />
          ) : (
            <Button title={copy.quranChildSetupTitle} onPress={() => setStarted(true)} />
          )
        ) : (
          <>
            <Glass style={styles.card}>
              <Text style={[styles.body, { color: j.ink }]}>
                {data.enabled ? copy.quranChildStatusOn({ strength: strengthLabel }) : copy.quranChildStatusOff}
              </Text>
              {data.enabled && (
                <Text style={[styles.note, { color: j.soft }]}>
                  {strength === 'firm' ? copy.quranLockStrengthFirmHint : copy.quranLockStrengthSoftHint}
                </Text>
              )}
              {hasSelection && native && <Text style={[styles.note, { color: j.soft }]}>{pickedSummary(native)}</Text>}
              {!data.goalReady && <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockGoalNeeded}</Text>}
            </Glass>

            {!unlocked ? (
              <Glass style={styles.card}>
                <Text style={[styles.note, { color: j.soft }]}>{copy.quranChildReadOnly}</Text>
                <PinField value={pin} onChange={setPin} />
                <Button
                  title={copy.quranChildUnlock}
                  disabled={!PIN_RE.test(pin) || verifying}
                  onPress={unlock}
                />
              </Glass>
            ) : (
              <>
                <Glass style={styles.card}>
                  {data.enabled ? (
                    <Button title={copy.quranChildTurnOff} disabled={busy} onPress={() => change({ enabled: false })} />
                  ) : (
                    <Button title={copy.quranChildTurnOn} disabled={busy} onPress={() => { touch(); setDisclosing(true); }} />
                  )}
                </Glass>

                {disclosing && (
                  <Glass style={styles.card}>
                    <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranChildDisclosureTitle}</Text>
                    {copy.quranChildDisclosure.map((line) => (
                      <Text key={line} style={[styles.note, { color: j.ink }]}>{line}</Text>
                    ))}
                    <Button
                      title={copy.quranChildAgree}
                      disabled={busy}
                      onPress={() => change({ enabled: true, acknowledgedPolicy: true }, () => setDisclosing(false))}
                    />
                    <Button quiet title={copy.quranLockParentNotNow} onPress={() => setDisclosing(false)} />
                  </Glass>
                )}

                <Glass style={styles.card}>
                  <Text style={[styles.label, { color: j.soft }]}>{copy.quranSelfLockStart}</Text>
                  <Stepper
                    minutes={startOf(data.lockStartTime)}
                    disabled={busy}
                    onChange={(m) => {
                      const time = formatStart(m);
                      if (TIME_RE.test(time)) change({ lockStartTime: time });
                    }}
                  />
                </Glass>

                <Glass style={styles.card}>
                  <Button quiet title={copy.quranChildChangeApps} disabled={busy} onPress={() => void changeApps()} />
                </Glass>

                {data.enabled && (
                  <Glass style={styles.card}>
                    <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranChildOpenForTitle}</Text>
                    <Button title={copy.quranLockParentOverride30} disabled={busy} onPress={() => openFor(30)} />
                    <Button title={copy.quranLockParentOverride60} disabled={busy} onPress={() => openFor(60)} />
                    <Button title={copy.quranLockParentOverride120} disabled={busy} onPress={() => openFor(120)} />
                  </Glass>
                )}
              </>
            )}
          </>
        )}
        {/* Testers only: the ADR 0027 spike screen (it has "Stop blocking"). Plain English on purpose; drawn only
            when EXPO_PUBLIC_QURAN_LOCK_SPIKE=1 AND the Parent PIN has been accepted by the server. */}
        {config.quranLockSpikeEnabled && unlocked && (
          <Button quiet title="Device checks" onPress={() => router.push('/quran-lock-spike')} />
        )}
      </View>
    </LargeTitle>
  );
}

function startOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 960;
}

const styles = StyleSheet.create({
  stack: { gap: 14, paddingTop: 4, paddingBottom: 40, paddingHorizontal: 20 },
  card: { padding: 16, gap: 10 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  body: { fontFamily: 'Inter-Medium', fontSize: 16 },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  label: { fontFamily: 'Inter-Medium', fontSize: 13 },
  time: { fontFamily: 'Inter-SemiBold', fontSize: 22 },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Inter-Regular', fontSize: 16 },
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  quiet: { minHeight: 44 },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
