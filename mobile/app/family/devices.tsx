import { childDeviceText, familyText } from '../../src/features/family/familyText';
import { errorText } from '../../src/api/errorText';
import { readableDate } from '../../src/i18n/dates';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { confirmAction } from '../../src/platform/confirm';
import { AccessibleTextInput as TextInput } from '../../src/ui/AccessibleTextInput';
import {
  PIN_RE,
  SIGN_IN_NAME_MAX,
  isGuessablePin,
  isSignInName,
  pairingLink,
  tidySignInName,
  useChildDevices,
  useChildLogin,
  useCreatePairing,
  useParentPinSet,
  useRevokeDevice,
  useSetChildLogin,
  useSetParentPin,
  type Pairing,
} from '../../src/api/childLogin';
import { useMe } from '../../src/api/queries';
import { ApiError } from '../../src/api/errors';
import { copy } from '../../src/copy';
import { QrCode } from '../../src/features/family/QrCode';
import { useJariya } from '../../src/theme/theme';
import { pinFieldProps } from '../../src/platform/pinField';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Glass } from '../../src/ui/Glass';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { BackButton } from '../../src/ui/BackButton';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/family'));
const message = (e: unknown) => errorText(e, copy.quranLockGeneric);
/** The one conflict the server reports for a name is another child of this family: said in our words. */
const saveMessage = (e: unknown) => (e instanceof ApiError && e.code === 'username_taken' ? copy.childLoginNameTaken : message(e));
/** A full new PIN the server would refuse as easy to guess: said on the spot, and not sent. */
const tooEasy = (pin: string) => PIN_RE.test(pin) && isGuessablePin(pin);

function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const j = useJariya();
  const { label, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.label, { color: j.soft }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={j.muted}
        autoCapitalize="none"
        autoCorrect={false}
        style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
        {...rest}
      />
    </View>
  );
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

/** A card that waits for the server before it shows anything to change. */
function CheckCard({ failed, checking, failedText, onRetry }: { failed: boolean; checking: string; failedText: string; onRetry: () => void }) {
  const j = useJariya();
  return (
    <Glass style={styles.card}>
      {failed ? (
        <>
          <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{failedText}</Text>
          <Button title={copy.retry} quiet onPress={onRetry} />
        </>
      ) : (
        <Text style={[styles.note, { color: j.soft }]}>{checking}</Text>
      )}
    </Glass>
  );
}

function ParentPinCard() {
  const j = useJariya();
  const status = useParentPinSet();
  const save = useSetParentPin();
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [editing, setEditing] = useState(false);
  const leaveEditor = () => {
    setPin('');
    setAgain('');
    setEditing(false);
    save.reset();
  };
  // Until the server has said whether a PIN exists, never offer the form: it would overwrite a PIN by accident.
  if (!status.data) {
    return (
      <CheckCard
        failed={!!status.error}
        checking={copy.parentPinChecking}
        failedText={copy.parentPinCheckFailed}
        onRetry={() => void status.refetch()}
      />
    );
  }
  if (status.data.set && !editing) {
    return (
      <Glass style={styles.card}>
        <Text style={[styles.title, { color: j.ink }]}>{copy.quranChildPinLabel}</Text>
        <Text style={[styles.note, { color: j.soft }]}>
          {familyText('parentPinWhy')}
        </Text>
        <Button title={familyText('parentPinChange')} quiet onPress={() => setEditing(true)} />
      </Glass>
    );
  }
  const mismatch = again.length === 6 && again !== pin;
  return (
    <Glass style={styles.card}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{familyText('parentPinChoose')}</Text>
      <Text style={[styles.note, { color: j.soft }]}>
        {familyText('parentPinUse')}
      </Text>
      <Field label={copy.quranChildPinLabel} value={pin} onChangeText={(t) => { save.reset(); setPin(t.replace(/\D/g, '').slice(0, 6)); }} keyboardType="number-pad" secureTextEntry maxLength={6} {...pinFieldProps} />
      <Field label={copy.parentPinAgainLabel} value={again} onChangeText={(t) => { save.reset(); setAgain(t.replace(/\D/g, '').slice(0, 6)); }} keyboardType="number-pad" secureTextEntry maxLength={6} {...pinFieldProps} />
      <Text style={[styles.note, { color: j.soft }]}>{copy.parentPinHint}</Text>
      {tooEasy(pin) ? (
        <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{copy.parentPinGuessable}</Text>
      ) : mismatch ? (
        <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{copy.parentPinMismatch}</Text>
      ) : (
        save.error && <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{message(save.error)}</Text>
      )}
      <Button
        title={familyText('parentPinSave')}
        disabled={!PIN_RE.test(pin) || tooEasy(pin) || again !== pin || save.isPending}
        onPress={() => save.mutate(pin, { onSuccess: leaveEditor })}
      />
      {status.data.set && <Button title={copy.cancel} quiet onPress={leaveEditor} />}
    </Glass>
  );
}

function LoginCard({ learnerId, name, email }: { learnerId: string; name: string; email: string | null }) {
  const j = useJariya();
  const login = useChildLogin(learnerId);
  const save = useSetChildLogin(learnerId);
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [editing, setEditing] = useState(false);
  const leaveEditor = () => {
    setPin('');
    setEditing(false);
    save.reset();
  };
  if (!login.data) {
    return (
      <CheckCard
        failed={!!login.error}
        checking={copy.childLoginChecking}
        failedText={copy.childLoginCheckFailed}
        onRetry={() => void login.refetch()}
      />
    );
  }
  const current = login.data.username ?? null;
  if (current && !editing) {
    return (
      <Glass style={styles.card}>
        <Text style={[styles.title, { color: j.ink }]}>{familyText('childSignIn', { name })}</Text>
        {email && <Text style={[styles.note, { color: j.soft }]}>{copy.childLoginEmailLine({ email })}</Text>}
        <Text style={[styles.note, { color: j.soft }]}>{copy.childLoginNameLine({ name: current })}</Text>
        <Button title={copy.childLoginChange} quiet onPress={() => { setUsername(current); setEditing(true); }} />
      </Glass>
    );
  }
  const ok = isSignInName(username) && PIN_RE.test(pin) && !tooEasy(pin);
  return (
    <Glass style={styles.card}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{familyText('childSignInSetUp', { name })}</Text>
      <Text style={[styles.note, { color: j.soft }]}>{copy.childLoginHow}</Text>
      <Field
        label={copy.childLoginNameLabel}
        value={username}
        onChangeText={(t) => { save.reset(); setUsername(t); }}
        maxLength={SIGN_IN_NAME_MAX}
        autoCapitalize="words"
        autoCorrect={false}
      />
      <Text style={[styles.note, { color: j.soft }]}>{copy.childLoginNameHint}</Text>
      <Field label={childDeviceText('childPin')} value={pin} onChangeText={(t) => { save.reset(); setPin(t.replace(/\D/g, '').slice(0, 6)); }} keyboardType="number-pad" secureTextEntry maxLength={6} {...pinFieldProps} />
      <Text style={[styles.note, { color: j.soft }]}>{copy.parentPinHint}</Text>
      {tooEasy(pin) ? (
        <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{copy.parentPinGuessable}</Text>
      ) : (
        save.error && <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{saveMessage(save.error)}</Text>
      )}
      <Button
        title={familyText('childSignInSave')}
        disabled={!ok || save.isPending}
        onPress={() => save.mutate({ username: tidySignInName(username), pin }, { onSuccess: leaveEditor })}
      />
      {current && <Button title={copy.cancel} quiet onPress={leaveEditor} />}
    </Glass>
  );
}

function QrCard({ learnerId, name }: { learnerId: string; name: string }) {
  const j = useJariya();
  const create = useCreatePairing(learnerId);
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [left, setLeft] = useState(0);
  const { mutate } = create;
  const start = useCallback(() => mutate(undefined, { onSuccess: setPairing }), [mutate]);

  useEffect(() => {
    if (!pairing) return;
    const tick = () => setLeft(Math.max(0, Math.round((new Date(pairing.expiresAt).getTime() - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [pairing]);

  const live = pairing && left > 0;
  return (
    <Glass style={styles.card}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{familyText('signInOnDevice', { name })}</Text>
      <Text style={[styles.note, { color: j.soft }]}>
        {familyText('codeHow', { choice: copy.welcomeChildJoin })}
      </Text>
      {live ? (
        <View style={styles.qr}>
          <QrCode value={pairingLink(pairing.token)} />
          <Text style={[styles.note, { color: j.soft }]}>{familyText('codeExpires', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })}</Text>
        </View>
      ) : (
        <Button title={familyText(pairing ? 'codeShowNew' : 'codeShow')} disabled={create.isPending} onPress={start} />
      )}
      {create.error && <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{message(create.error)}</Text>}
    </Glass>
  );
}

function DevicesCard({ learnerId, name }: { learnerId: string; name: string }) {
  const j = useJariya();
  const devices = useChildDevices(learnerId);
  const revoke = useRevokeDevice(learnerId);
  return (
    <Glass style={styles.card}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{familyText('devicesSignedIn')}</Text>
      {devices.error && !devices.data ? (
        <ErrorCard error={devices.error} onRetry={() => void devices.refetch()} />
      ) : !devices.data ? (
        <Text style={[styles.note, { color: j.soft }]}>…</Text>
      ) : devices.data.length === 0 ? (
        <Text style={[styles.note, { color: j.soft }]}>{familyText('devicesNone', { name })}</Text>
      ) : (
        devices.data.map((d) => (
          <View key={d.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.body, { color: j.ink }]}>{d.label}</Text>
              <Text style={[styles.note, { color: j.soft }]}>
                {d.lastSeenAt ? familyText('deviceLastUsed', { date: readableDate(d.lastSeenAt) }) : familyText('deviceNotUsed')}
              </Text>
            </View>
            <Button
              title={familyText('signOut')}
              quiet
              disabled={revoke.isPending}
              onPress={() =>
                confirmAction({
                  title: familyText('deviceSignOutTitle', { device: d.label }),
                  body: familyText('deviceSignOutBody', { name }),
                  cancel: copy.cancel,
                  confirm: familyText('signOut'),
                  destructive: true,
                  onConfirm: () => revoke.mutate(d.id),
                })
              }
            />
          </View>
        ))
      )}
      {revoke.error && <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{message(revoke.error)}</Text>}
    </Glass>
  );
}

/** Parent screen: set up a child's sign-in, show the pairing QR code, and manage their devices. */
export default function ChildDevices() {
  const j = useJariya();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const learner = me.data?.learners.find((l) => l.id === id && l.kind === 'child');
  return (
    <LargeTitle
      title={familyText('devicesTitle')}
      top={
        <BackButton onPress={leave} />
      }
    >
      <View style={styles.stack}>
        {!me.data && me.error ? (
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        ) : !learner ? (
          <Text style={[styles.note, { color: j.soft }]}>{familyText('profileUnavailable')}</Text>
        ) : (
          <>
            <ParentPinCard />
            <LoginCard learnerId={learner.id} name={learner.displayName} email={me.data?.email ?? null} />
            <QrCard learnerId={learner.id} name={learner.displayName} />
            <DevicesCard learnerId={learner.id} name={learner.displayName} />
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
  note: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  label: { fontFamily: 'Inter-Medium', fontSize: 13 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Inter-Regular', fontSize: 16 },
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  quiet: { minHeight: 44 },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  qr: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
