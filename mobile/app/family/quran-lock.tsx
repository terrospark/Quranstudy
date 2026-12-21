import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../src/ui/AccessibleTextInput';
import { useChildDevices, useParentPinSet } from '../../src/api/childLogin';
import { ApiError } from '../../src/api/client';
import { useMe } from '../../src/api/queries';
import {
  TIME_RE,
  startTooLate,
  useEndOverride,
  useQuranLock,
  useStartOverride,
  useUpdateQuranLock,
  type QuranLockChanges,
} from '../../src/api/quranLock';
import { copy } from '../../src/copy';
import { useJariya } from '../../src/theme/theme';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Glass } from '../../src/ui/Glass';
import { LargeTitle } from '../../src/ui/LargeTitle';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/family'));

const overrides = () => [
  { minutes: 30, label: copy.quranLockParentOverride30 },
  { minutes: 60, label: copy.quranLockParentOverride60 },
  { minutes: 120, label: copy.quranLockParentOverride120 },
];
const TAMPER_SHOWN = 10;

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayAndClock = (iso: string) =>
  new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const CLOCK_TICK_MS = 30_000;

/** Plain words for what a Parent can run into. Server English is never shown, except "can't reach Jariya". */
function friendly(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'parent_pin_required') return copy.quranLockParentPinNeeded;
    if (e.code === 'daily_goal_required') return copy.quranLockSetGoal;
    if (e.code === 'consent_required') return copy.quranLockParentNoConsent;
    if (e.code === 'setup_on_device_required') return copy.quranLockSetupOnDevice;
    if (e.code === 'policy_ack_required') return copy.quranLockPolicyAckNeeded;
    if (e.code === 'device_required') return copy.quranLockDeviceNeeded;
    if (e.code === 'allowlist_full') return copy.quranLockAllowlistFull;
    if (e.code === 'offline') return e.message || copy.quranLockGeneric;
    if (e.status === 400) return copy.quranLockBadChange;
  }
  return copy.quranLockGeneric;
}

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

function Back() {
  const j = useJariya();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={copy.quranLockParentBack} onPress={leave} style={styles.back}>
      <Text style={[styles.buttonText, { color: j.accent }]}>{`‹ ${copy.quranLockParentBack}`}</Text>
    </Pressable>
  );
}

export default function ParentQuranLockScreen() {
  const j = useJariya();
  const { id } = useLocalSearchParams<{ id: string }>();
  const lock = useQuranLock(id ?? null);
  const devices = useChildDevices(id ?? '');
  const me = useMe();
  const pin = useParentPinSet();
  const update = useUpdateQuranLock(id ?? null);
  const start = useStartOverride(id ?? null);
  const end = useEndOverride(id ?? null);
  const [picked, setPicked] = useState<string | null>(null);
  const [disclosing, setDisclosing] = useState(false);
  const [time, setTime] = useState<string | null>(null);
  const [savedError, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // "Apps open until 4:10" must stop saying so once 4:10 has passed.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(t);
  }, []);
  // Once a Parent PIN exists, the "set a PIN first" line and its shortcut have done their job.
  const pinIsSet = pin.data?.set === true;
  const error = pinIsSet && savedError === copy.quranLockParentPinNeeded ? null : savedError;

  const data = lock.data;
  const busy = update.isPending || start.isPending || end.isPending;
  const phones = devices.data ?? [];
  // The phone that already holds the lock is the starting choice; one lock phone per child.
  const chosen = picked ?? (data?.device && phones.some((d) => d.id === data.device?.id) ? data.device.id : null);
  const moving = !!chosen && !!data?.device && chosen !== data.device.id;
  // An iPhone chooses its own apps and strength on the child's phone; the Parent only steers it.
  const iphone = data?.device?.platform === 'ios' ? data.device : null;
  const childName = me.data?.learners.find((l) => l.id === id)?.displayName ?? iphone?.label ?? '';
  const strengthLabel = data?.iosStrength === 'firm' ? copy.quranLockStrengthFirm : copy.quranLockStrengthSoft;
  // Enabled for an iPhone that has not been set up on the phone itself: nothing locks yet.
  const waitingForPhone = !!data?.enabled && !!iphone && data.iosStrength === null;
  // A signed-out lock phone leaves the lock without a phone: nothing locks, so show it as off.
  const holdsPhone = !!data?.enabled && !!data.device;
  const isOn = holdsPhone && !waitingForPhone;
  const needsSetupOnPhone = !!data && !data.enabled && !!iphone && chosen === iphone.id && data.iosStrength === null;
  const overrideActive = !!data?.overrideUntil && new Date(data.overrideUntil).getTime() > now;

  // Every action reports through the same calm line; a success clears the last one.
  const run = (go: (cbs: { onSuccess: () => void; onError: (e: unknown) => void }) => void, after?: () => void) => {
    setError(null);
    go({
      onSuccess: () => {
        setNow(Date.now());
        after?.();
      },
      onError: (e) => {
        setError(friendly(e));
        setDisclosing(false);
      },
    });
  };
  const change = (changes: QuranLockChanges, after?: () => void) =>
    run((cbs) => update.mutate(changes, cbs), after);

  return (
    <LargeTitle title={copy.quranLockTitle} top={<Back />}>
      <View style={styles.stack}>
        <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockIntro}</Text>

        {error && (
          <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>
            {error}
          </Text>
        )}
        {error === copy.quranLockParentPinNeeded && (
          <Button quiet title={copy.quranLockParentOpenSignIn} onPress={() => router.push({ pathname: '/family/devices', params: { id } })} />
        )}

        {lock.isError ? (
          <ErrorCard error={lock.error} onRetry={() => void lock.refetch()} message={friendly(lock.error)} />
        ) : !data ? null : (
          <>
            <Glass style={styles.card}>
              <Text style={[styles.body, { color: j.ink }]}>{isOn ? copy.quranLockParentOn : copy.quranLockParentOff}</Text>
              {isOn && data.device && (
                <Text style={[styles.note, { color: j.soft }]}>
                  {iphone && data.iosStrength
                    ? copy.quranLockParentLockingIphone({ device: data.device.label, strength: strengthLabel })
                    : copy.quranLockParentLocking({ device: data.device.label })}
                </Text>
              )}
              {isOn && iphone && data.iosStrength && (
                <Text style={[styles.note, { color: j.soft }]}>
                  {data.iosStrength === 'firm' ? copy.quranLockStrengthFirmHint : copy.quranLockStrengthSoftHint}
                </Text>
              )}
              {isOn && (
                <Text style={[styles.note, { color: j.soft }]}>
                  {data.lastCheckinAt
                    ? copy.quranLockParentLastCheckin({ time: dayAndClock(data.lastCheckinAt) })
                    : copy.quranLockParentNoCheckin}
                </Text>
              )}
              {data.stale && <Text style={[styles.note, { color: j.error }]}>{copy.quranLockStale}</Text>}
              {!data.goalReady && (
                <>
                  <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockSetGoal}</Text>
                  <Button
                    quiet
                    title={copy.setGoal}
                    onPress={() => router.push({ pathname: '/family/daily-goal', params: { id } })}
                  />
                </>
              )}
            </Glass>

            {waitingForPhone && (
              <Glass style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
                  {copy.quranLockParentSetupOnPhoneTitle({ name: childName })}
                </Text>
                {copy.quranLockParentSetupOnPhoneSteps.map((line) => (
                  <Text key={line} style={[styles.note, { color: j.ink }]}>{line}</Text>
                ))}
              </Glass>
            )}

            {holdsPhone ? (
              <Button quiet title={copy.quranLockParentTurnOff} disabled={busy} onPress={() => change({ enabled: false })} />
            ) : (
              <Glass style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranLockParentChoosePhone}</Text>
                {phones.length === 0 && (
                  <Text style={[styles.note, { color: j.soft }]}>
                    {devices.isError ? copy.quranLockGeneric : copy.quranLockParentNoPhone}
                  </Text>
                )}
                {phones.map((d) => (
                  <Pressable
                    key={d.id}
                    accessibilityRole="radio"
                    accessibilityLabel={copy.quranLockParentUse({ label: d.label })}
                    accessibilityState={{ selected: chosen === d.id }}
                    onPress={() => setPicked(d.id)}
                    style={[styles.choice, { borderColor: chosen === d.id ? j.accent : j.outline, backgroundColor: j.surface }]}
                  >
                    <Text style={[styles.body, { color: j.ink }]}>{`${chosen === d.id ? '✓ ' : ''}${d.label}`}</Text>
                  </Pressable>
                ))}
                {moving && <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockMoves}</Text>}
                {needsSetupOnPhone ? (
                  <>
                    <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
                      {copy.quranLockParentSetupOnPhoneTitle({ name: childName })}
                    </Text>
                    {copy.quranLockParentSetupOnPhoneSteps.map((line) => (
                      <Text key={line} style={[styles.note, { color: j.ink }]}>{line}</Text>
                    ))}
                  </>
                ) : (
                  <Button
                    title={copy.quranLockParentTurnOn}
                    disabled={busy || !data.goalReady || !chosen}
                    onPress={() => setDisclosing(true)}
                  />
                )}
              </Glass>
            )}

            {disclosing && !holdsPhone && (
              <Glass style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranLockDisclosureTitle}</Text>
                {copy.quranLockParentDisclosure.map((line) => (
                  <Text key={line} style={[styles.note, { color: j.ink }]}>{line}</Text>
                ))}
                <Button
                  title={copy.quranLockConfirm}
                  disabled={busy || !chosen}
                  onPress={() =>
                    chosen && change({ enabled: true, deviceId: chosen, acknowledgedPolicy: true }, () => setDisclosing(false))
                  }
                />
                <Button quiet title={copy.quranLockParentNotNow} onPress={() => setDisclosing(false)} />
              </Glass>
            )}

            {isOn && (
              <Glass style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranLockParentUnlockTitle}</Text>
                {overrideActive && data.overrideUntil ? (
                  <>
                    <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockParentUnlockedUntil({ time: clock(data.overrideUntil) })}</Text>
                    <Button
                      title={copy.quranLockParentLockAgain}
                      disabled={busy}
                      onPress={() => run((cbs) => end.mutate(undefined, cbs))}
                    />
                  </>
                ) : (
                  overrides().map((o) => (
                    <Button
                      key={o.minutes}
                      quiet
                      title={o.label}
                      disabled={busy}
                      onPress={() => run((cbs) => start.mutate({ minutes: o.minutes }, cbs))}
                    />
                  ))
                )}
              </Glass>
            )}

            <Glass style={styles.card}>
              <Text style={[styles.label, { color: j.soft }]}>{copy.quranLockParentStartLabel}</Text>
              <TextInput
                accessibilityLabel={copy.quranLockParentStartA11y}
                placeholderTextColor={j.muted}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                value={time ?? data.lockStartTime}
                onChangeText={setTime}
                style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
              />
              {time !== null && startTooLate(time) ? (
                <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{copy.quranLockParentStartTooLate}</Text>
              ) : (
                <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockParentStartHint}</Text>
              )}
              <Button
                title={copy.quranLockParentSaveStart}
                disabled={busy || time === null || !TIME_RE.test(time) || startTooLate(time) || time === data.lockStartTime}
                onPress={() => time && change({ lockStartTime: time }, () => setTime(null))}
              />
            </Glass>

            {iphone ? (
              <Glass style={styles.card}>
                <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockParentAppsOnPhone({ name: childName })}</Text>
              </Glass>
            ) : (
            <Glass style={styles.card}>
              <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranLockParentAppsTitle}</Text>
              {data.allowlist.map((a) => (
                <View key={a.package} style={styles.row}>
                  <Text style={[styles.body, { color: j.ink, flex: 1 }]}>{a.label}</Text>
                  <Button quiet title={copy.quranLockParentRemove({ label: a.label })} disabled={busy} onPress={() => change({ allowlistRemove: [a.package] })} />
                </View>
              ))}
              {data.allowlist.length === 0 && <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockParentNoApps}</Text>}
              <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockAddOnChild}</Text>
            </Glass>
            )}

            <Glass style={styles.card}>
              <View style={styles.row}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.note, { color: j.ink }]}>{copy.quranLockRequireAdhkar}</Text>
                  <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockRequireAdhkarHint}</Text>
                </View>
                <Switch
                  accessibilityLabel={copy.quranLockRequireAdhkar}
                  value={!!data.requireAdhkar}
                  disabled={busy}
                  onValueChange={(on) => change({ requireAdhkar: on })}
                />
              </View>
            </Glass>

            <Glass style={styles.card}>
              <View style={styles.row}>
                <Text style={[styles.note, { color: j.ink, flex: 1 }]}>{copy.quranLockEmailAlerts}</Text>
                <Switch
                  accessibilityLabel={copy.quranLockParentEmailA11y}
                  value={data.emailAlerts}
                  disabled={busy}
                  onValueChange={(on) => change({ emailAlerts: on })}
                />
              </View>
            </Glass>

            {data.tamper.length > 0 && (
              <Glass style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranLockParentRecent}</Text>
                {[...data.tamper]
                  .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
                  .slice(0, TAMPER_SHOWN)
                  .map((t) => (
                    <Text key={t.id} style={[styles.note, { color: j.ink }]}>
                      {`${copy.quranLockTamper[t.type]} · ${dayAndClock(t.at)}`}
                    </Text>
                  ))}
              </Glass>
            )}
          </>
        )}
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14, paddingTop: 4, paddingBottom: 40, paddingHorizontal: 20 },
  card: { padding: 16, gap: 10 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  body: { fontFamily: 'Inter-Medium', fontSize: 16 },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  label: { fontFamily: 'Inter-Medium', fontSize: 13 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Inter-Regular', fontSize: 16 },
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  quiet: { minHeight: 44 },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  choice: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
