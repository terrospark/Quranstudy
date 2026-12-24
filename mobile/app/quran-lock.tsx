import { errorText } from '../src/api/errorText';
import { router } from '../src/navigation/router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { ThemedSwitch } from '../src/ui/ThemedSwitch';
import { AccessibleTextInput as TextInput } from '../src/ui/AccessibleTextInput';
import { PIN_RE } from '../src/api/childLink';
import { ApiError } from '../src/api/client';
import { TIME_RE, useQuranLock, useUpdateQuranLock, type QuranLockChanges } from '../src/api/quranLock';
import { config } from '../src/config';
import { copy } from '../src/copy';
import { t } from '../src/i18n/store';
import { ChildLockScreen } from '../src/features/quranLock/child/ChildLockScreen';
import { syncQuranLock } from '../src/features/quranLock/sync';
import { quranLockNative, type LaunchableApp, type Permissions } from '../src/native/quranLock';
import { useChildDevice } from '../src/state/childDevice';
import { useJariya } from '../src/theme/theme';
import { pinFieldProps } from '../src/platform/pinField';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { ErrorCard } from '../src/ui/ErrorCard';
import { Glass } from '../src/ui/Glass';
import { LargeTitle } from '../src/ui/LargeTitle';
import { NativeOnly } from '../src/platform/NativeOnly';
import { BackButton } from '../src/ui/BackButton';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/** Calm wording for the errors a child can meet; anything else shows the server's own message. */
function friendly(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'parent_pin_required') return copy.quranLockPinNeeded;
    if (e.code === 'daily_goal_required') return copy.quranLockGoalNeeded;
    if (e.code === 'consent_required') return copy.quranLockNoConsent;
    return errorText(e, copy.quranLockGeneric);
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

function PermissionRow({ name, granted, openLabel, onOpen }: { name: string; granted: boolean; openLabel: string; onOpen: () => void }) {
  const j = useJariya();
  return (
    <View style={styles.permRow}>
      <Text style={[styles.body, { color: j.ink, flex: 1 }]}>{t(granted ? 'androidLock.allowed' : 'androidLock.notAllowed', { name })}</Text>
      <Button quiet title={openLabel} onPress={onOpen} />
    </View>
  );
}

function AndroidQuranLockScreen() {
  const j = useJariya();
  const supported = quranLockNative.isSupported();
  const learnerId = useChildDevice((s) => s.learnerId);
  const lock = useQuranLock(supported ? learnerId : null);
  const update = useUpdateQuranLock(learnerId);
  const [perms, setPerms] = useState<Permissions | null>(null);
  // The Parent PIN lives only in this component's state for this visit: never stored, never logged.
  const [pin, setPin] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disclosing, setDisclosing] = useState(false);
  const [time, setTime] = useState<string | null>(null);
  const [apps, setApps] = useState<LaunchableApp[] | null>(null);

  const refreshPerms = useCallback(() => {
    quranLockNative.getPermissions().then(setPerms, () => setPerms(null));
  }, []);
  useEffect(() => {
    if (!supported) return;
    refreshPerms();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refreshPerms();
    });
    return () => sub.remove();
  }, [supported, refreshPerms]);

  if (!supported) {
    return (
      <LargeTitle title={copy.quranLockTitle} top={<BackButton onPress={leave} />}>
        <View style={styles.stack}>
          <Glass style={styles.card}>
            <Text style={[styles.body, { color: j.ink }]}>{copy.quranLockUnsupported}</Text>
          </Glass>
        </View>
      </LargeTitle>
    );
  }

  const change = (changes: QuranLockChanges, after?: () => void) => {
    setError(null);
    update.mutate(
      { ...changes, parentPin: pin },
      {
        onSuccess: () => {
          after?.();
          if (learnerId) syncQuranLock(learnerId).catch(() => {});
        },
        onError: (e) => {
          setError(friendly(e));
          setDisclosing(false);
          // The server checks the PIN: a wrong one, or a lock-out, puts the controls back to read-only.
          if (e instanceof ApiError && (e.code === 'wrong_pin' || e.code === 'locked' || e.status === 429)) {
            setPin('');
            setUnlocked(false);
          }
        },
      },
    );
  };

  const data = lock.data;
  const busy = update.isPending;
  const allowed = new Set((data?.allowlist ?? []).map((a) => a.package));

  const loadApps = () => {
    quranLockNative.listLaunchableApps().then(setApps, () => setApps([]));
  };

  return (
    <LargeTitle title={copy.quranLockTitle} top={<BackButton onPress={leave} />}>
      <View style={styles.stack}>
        <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockIntro}</Text>

        <Glass style={styles.card}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{t('androidLock.permissions')}</Text>
          <PermissionRow
            name={t('androidLock.usage')}
            granted={perms?.usageAccess === true}
            openLabel={t('androidLock.openUsage')}
            onOpen={() => void quranLockNative.openUsageAccessSettings()}
          />
          <PermissionRow
            name={t('androidLock.overlay')}
            granted={perms?.overlay === true}
            openLabel={t('androidLock.openOverlay')}
            onOpen={() => void quranLockNative.openOverlaySettings()}
          />
        </Glass>

        {error && (
          <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>
            {error}
          </Text>
        )}

        {!unlocked ? (
          <Glass style={styles.card}>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{t('androidLock.pinNeeded')}</Text>
            <Text style={[styles.note, { color: j.soft }]}>
              {t('androidLock.pinWhy')}
            </Text>
            <TextInput
              accessibilityLabel={copy.quranChildPinLabel}
              placeholder={copy.quranChildPinLabel}
              placeholderTextColor={j.muted}
              keyboardType="number-pad"
              secureTextEntry
              {...pinFieldProps}
              maxLength={6}
              value={pin}
              onChangeText={(text) => setPin(text.replace(/\D/g, '').slice(0, 6))}
              style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
            />
            <Button
              title={t('androidLock.change')}
              disabled={!PIN_RE.test(pin)}
              onPress={() => {
                setError(null);
                setUnlocked(true);
              }}
            />
          </Glass>
        ) : lock.isError ? (
          <ErrorCard error={lock.error} onRetry={() => void lock.refetch()} message={friendly(lock.error)} />
        ) : !data ? null : (
          <>
            <Glass style={styles.card}>
              <View style={styles.permRow}>
                <Text style={[styles.body, { color: j.ink, flex: 1 }]}>{data.enabled ? copy.quranLockParentOn : copy.quranLockParentOff}</Text>
                <ThemedSwitch
                  accessibilityLabel={t('androidLock.toggle')}
                  value={data.enabled}
                  disabled={busy}
                  onValueChange={(on) => (on ? setDisclosing(true) : change({ enabled: false }))}
                />
              </View>
              {!data.goalReady && <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockGoalNeeded}</Text>}
            </Glass>

            {disclosing && (
              <Glass style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranLockDisclosureTitle}</Text>
                {copy.quranLockDisclosure.map((line) => (
                  <Text key={line} style={[styles.note, { color: j.ink }]}>{line}</Text>
                ))}
                <Button
                  title={copy.quranLockConfirm}
                  disabled={busy}
                  onPress={() => change({ enabled: true, acknowledgedPolicy: true }, () => setDisclosing(false))}
                />
                <Button quiet title={copy.quranLockParentNotNow} onPress={() => setDisclosing(false)} />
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
              <Button
                title={copy.quranLockParentSaveStart}
                disabled={busy || time === null || !TIME_RE.test(time) || time === data.lockStartTime}
                onPress={() => time && change({ lockStartTime: time }, () => setTime(null))}
              />
            </Glass>

            <Glass style={styles.card}>
              <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.quranLockParentAppsTitle}</Text>
              {data.allowlist.map((a) => (
                <View key={a.package} style={styles.permRow}>
                  <Text style={[styles.body, { color: j.ink, flex: 1 }]}>{a.label}</Text>
                  <Button quiet title={copy.quranLockParentRemove({ label: a.label })} disabled={busy} onPress={() => change({ allowlistRemove: [a.package] })} />
                </View>
              ))}
              {data.allowlist.length === 0 && <Text style={[styles.note, { color: j.soft }]}>{copy.quranLockParentNoApps}</Text>}
              <Text style={[styles.note, { color: j.soft }]}>
                {t('androidLock.listPrivate')}
              </Text>
              {apps === null ? (
                <Button quiet title={t('androidLock.addApp')} onPress={loadApps} />
              ) : (
                apps
                  .filter((a) => !allowed.has(a.package))
                  .map((a) => (
                    <Button
                      key={a.package}
                      quiet
                      title={t('androidLock.add', { name: a.label })}
                      disabled={busy}
                      onPress={() => change({ allowlistAdd: [{ package: a.package, label: a.label }] })}
                    />
                  ))
              )}
            </Glass>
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
  permRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

/**
 * Browser build: the "this is in the Jariya app" card (src/platform/webPolicy). Phones: the screen.
 * On an iPhone in the child-lock test build it is the Screen Time lock; everywhere else the Android one.
 */
export default function QuranLockScreenRoute() {
  return (
    <NativeOnly feature="quranLock">
      {Platform.OS === 'ios' && config.quranLockChildEnabled ? <ChildLockScreen /> : <AndroidQuranLockScreen />}
    </NativeOnly>
  );
}
