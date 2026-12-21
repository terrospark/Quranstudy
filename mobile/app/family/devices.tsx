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

const leave = () => (router.canGoBack() ? router.back() : router.replace('/family'));
const message = (e: unknown) => (e instanceof Error ? e.message : 'That did not work. Try again.');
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
        <Text style={[styles.title, { color: j.ink }]}>Parent PIN</Text>
        <Text style={[styles.note, { color: j.soft }]}>
          {"Only you should know it. Your child's phone asks for it to sign out or change Quran Lock."}
        </Text>
        <Button title="Change Parent PIN" quiet onPress={() => setEditing(true)} />
      </Glass>
    );
  }
  const mismatch = again.length === 6 && again !== pin;
  return (
    <Glass style={styles.card}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>Choose a Parent PIN</Text>
      <Text style={[styles.note, { color: j.soft }]}>
        {"You type it on your child's phone to sign out or change Quran Lock. Keep it to yourself."}
      </Text>
      <Field label="Parent PIN" value={pin} onChangeText={(t) => { save.reset(); setPin(t.replace(/\D/g, '').slice(0, 6)); }} keyboardType="number-pad" secureTextEntry maxLength={6} {...pinFieldProps} />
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
        title="Save Parent PIN"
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
        <Text style={[styles.title, { color: j.ink }]}>{`${name}'s sign-in`}</Text>
        {email && <Text style={[styles.note, { color: j.soft }]}>{copy.childLoginEmailLine({ email })}</Text>}
        <Text style={[styles.note, { color: j.soft }]}>{copy.childLoginNameLine({ name: current })}</Text>
        <Button title={copy.childLoginChange} quiet onPress={() => { setUsername(current); setEditing(true); }} />
      </Glass>
    );
  }
  const ok = isSignInName(username) && PIN_RE.test(pin) && !tooEasy(pin);
  return (
    <Glass style={styles.card}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{`Set up ${name}'s sign-in`}</Text>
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
      <Field label="Child PIN" value={pin} onChangeText={(t) => { save.reset(); setPin(t.replace(/\D/g, '').slice(0, 6)); }} keyboardType="number-pad" secureTextEntry maxLength={6} {...pinFieldProps} />
      <Text style={[styles.note, { color: j.soft }]}>{copy.parentPinHint}</Text>
      {tooEasy(pin) ? (
        <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{copy.parentPinGuessable}</Text>
      ) : (
        save.error && <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>{saveMessage(save.error)}</Text>
      )}
      <Button
        title="Save sign-in"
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
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{`Sign in on ${name}'s device`}</Text>
      <Text style={[styles.note, { color: j.soft }]}>
        On their device choose “My parent set this up for me”, then scan this code. It works once, for 10 minutes.
      </Text>
      {live ? (
        <View style={styles.qr}>
          <QrCode value={pairingLink(pairing.token)} />
          <Text style={[styles.note, { color: j.soft }]}>{`Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</Text>
        </View>
      ) : (
        <Button title={pairing ? 'Show a new code' : 'Show code'} disabled={create.isPending} onPress={start} />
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
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>Signed-in devices</Text>
      {devices.error && !devices.data ? (
        <ErrorCard error={devices.error} onRetry={() => void devices.refetch()} />
      ) : !devices.data ? (
        <Text style={[styles.note, { color: j.soft }]}>…</Text>
      ) : devices.data.length === 0 ? (
        <Text style={[styles.note, { color: j.soft }]}>{`${name} is not signed in on any device.`}</Text>
      ) : (
        devices.data.map((d) => (
          <View key={d.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.body, { color: j.ink }]}>{d.label}</Text>
              <Text style={[styles.note, { color: j.soft }]}>
                {d.lastSeenAt ? `Last used ${new Date(d.lastSeenAt).toLocaleDateString()}` : 'Not used yet'}
              </Text>
            </View>
            <Button
              title="Sign out"
              quiet
              disabled={revoke.isPending}
              onPress={() =>
                confirmAction({
                  title: `Sign out ${d.label}?`,
                  body: `${name} will be signed out on that device straight away.`,
                  cancel: 'Cancel',
                  confirm: 'Sign out',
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
      title="Sign-in & devices"
      top={
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
          <Text style={[styles.buttonText, { color: j.accent }]}>‹ Back</Text>
        </Pressable>
      }
    >
      <View style={styles.stack}>
        {!me.data && me.error ? (
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        ) : !learner ? (
          <Text style={[styles.note, { color: j.soft }]}>This profile is not available.</Text>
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
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
