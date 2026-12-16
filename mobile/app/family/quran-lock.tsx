import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../src/ui/AccessibleTextInput';
import { useChildDevices } from '../../src/api/childLogin';
import { ApiError } from '../../src/api/client';
import {
  TIME_RE,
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

const OVERRIDES = [
  { minutes: 30, label: 'Unlock for 30 minutes' },
  { minutes: 60, label: 'Unlock for 1 hour' },
  { minutes: 120, label: 'Unlock for 2 hours' },
];
const TAMPER_SHOWN = 10;

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayAndClock = (iso: string) =>
  new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Calm wording for what a Parent can run into; anything else shows the server's own message. */
function friendly(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'parent_pin_required') return copy.quranLockParentPinNeeded;
    if (e.code === 'daily_goal_required') return copy.quranLockSetGoal;
    if (e.code === 'consent_required') return copy.quranLockParentNoConsent;
    return e.message || copy.quranLockGeneric;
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
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
      <Text style={[styles.buttonText, { color: j.accent }]}>‹ Back</Text>
    </Pressable>
  );
}

export default function ParentQuranLockScreen() {
  const j = useJariya();
  const { id } = useLocalSearchParams<{ id: string }>();
  const lock = useQuranLock(id ?? null);
  const devices = useChildDevices(id ?? '');
  const update = useUpdateQuranLock(id ?? null);
  const start = useStartOverride(id ?? null);
  const end = useEndOverride(id ?? null);
  const [picked, setPicked] = useState<string | null>(null);
  const [disclosing, setDisclosing] = useState(false);
  const [time, setTime] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const data = lock.data;
  const busy = update.isPending || start.isPending || end.isPending;
  const phones = devices.data ?? [];
  // The phone that already holds the lock is the starting choice; one lock phone per child.
  const chosen = picked ?? (data?.device && phones.some((d) => d.id === data.device?.id) ? data.device.id : null);
  const moving = !!chosen && !!data?.device && chosen !== data.device.id;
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
          <Button quiet title="Open Sign in on your child's device" onPress={() => router.push({ pathname: '/family/devices', params: { id } })} />
        )}

        {lock.isError ? (
          <ErrorCard error={lock.error} onRetry={() => void lock.refetch()} message={friendly(lock.error)} />
        ) : !data ? null : (
          <>
            <Glass style={styles.card}>
              <Text style={[styles.body, { color: j.ink }]}>{data.enabled ? 'Quran Lock is on' : 'Quran Lock is off'}</Text>
              {data.enabled && data.device && (
                <Text style={[styles.note, { color: j.soft }]}>{`Locking ${data.device.label}`}</Text>
              )}
              {data.enabled && (
                <Text style={[styles.note, { color: j.soft }]}>
                  {data.lastCheckinAt ? `Last checked in ${dayAndClock(data.lastCheckinAt)}` : "Hasn't checked in yet"}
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

            {data.enabled ? (
              <Button quiet title="Turn off Quran Lock" disabled={busy} onPress={() => change({ enabled: false })} />
            ) : (
              <Glass style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>Choose the phone to lock</Text>
                {phones.length === 0 && (
                  <Text style={[styles.note, { color: j.soft }]}>
                    {devices.isError ? copy.quranLockGeneric : "No phone is signed in for your child yet."}
                  </Text>
                )}
                {phones.map((d) => (
                  <Pressable
                    key={d.id}
                    accessibilityRole="radio"
                    accessibilityLabel={`Use ${d.label}`}
                    accessibilityState={{ selected: chosen === d.id }}
                    onPress={() => setPicked(d.id)}
                    style={[styles.choice, { borderColor: chosen === d.id ? j.accent : j.outline, backgroundColor: j.surface }]}
                  >
                    <Text style={[styles.body, { color: j.ink }]}>{`${chosen === d.id ? '✓ ' : ''}${d.label}`}</Text>
                  </Pressable>
                ))}
                {moving && <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockMoves}</Text>}
                <Button
                  title="Turn on Quran Lock"
                  disabled={busy || !data.goalReady || !chosen}
                  onPress={() => setDisclosing(true)}
                />
              </Glass>
            )}

            {disclosing && !data.enabled && (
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
                <Button quiet title="Not now" onPress={() => setDisclosing(false)} />
              </Glass>
            )}

            {data.enabled && (
              <Glass style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>Unlock for a while</Text>
                {overrideActive && data.overrideUntil ? (
                  <>
                    <Text style={[styles.note, { color: j.soft }]}>{`Unlocked until ${clock(data.overrideUntil)}`}</Text>
                    <Button
                      title="Lock again"
                      disabled={busy}
                      onPress={() => run((cbs) => end.mutate(undefined, cbs))}
                    />
                  </>
                ) : (
                  OVERRIDES.map((o) => (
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
              <Text style={[styles.label, { color: j.soft }]}>Lock Start Time (24-hour, like 16:00)</Text>
              <TextInput
                accessibilityLabel="Lock Start Time"
                placeholderTextColor={j.muted}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                value={time ?? data.lockStartTime}
                onChangeText={setTime}
                style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
              />
              <Button
                title="Save start time"
                disabled={busy || time === null || !TIME_RE.test(time) || time === data.lockStartTime}
                onPress={() => time && change({ lockStartTime: time }, () => setTime(null))}
              />
            </Glass>

            <Glass style={styles.card}>
              <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>Apps that stay open</Text>
              {data.allowlist.map((a) => (
                <View key={a.package} style={styles.row}>
                  <Text style={[styles.body, { color: j.ink, flex: 1 }]}>{a.label}</Text>
                  <Button quiet title={`Remove ${a.label}`} disabled={busy} onPress={() => change({ allowlistRemove: [a.package] })} />
                </View>
              ))}
              {data.allowlist.length === 0 && <Text style={[styles.note, { color: j.soft }]}>No apps added yet.</Text>}
              <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockAddOnChild}</Text>
            </Glass>

            <Glass style={styles.card}>
              <View style={styles.row}>
                <Text style={[styles.note, { color: j.ink, flex: 1 }]}>{copy.quranLockEmailAlerts}</Text>
                <Switch
                  accessibilityLabel="Email alerts"
                  value={data.emailAlerts}
                  disabled={busy}
                  onValueChange={(on) => change({ emailAlerts: on })}
                />
              </View>
            </Glass>

            {data.tamper.length > 0 && (
              <Glass style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>Recent changes on the phone</Text>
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
