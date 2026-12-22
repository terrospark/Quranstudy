import { childDeviceText, familyText } from '../src/features/family/familyText';
import { router } from '../src/navigation/router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../src/ui/AccessibleTextInput';
import { childSignOut } from '../src/api/childSession';
import { PIN_RE } from '../src/api/childLink';
import { useActiveLearnerId, useMe } from '../src/api/queries';
import { config } from '../src/config';
import { copy } from '../src/copy';
import { friendlyLockError } from '../src/features/quranLock/child/friendlyError';
import { useIsChildDevice } from '../src/state/childDevice';
import { useJariya } from '../src/theme/theme';
import { pinFieldProps } from '../src/platform/pinField';
import { AccessibleText as Text } from '../src/ui/AccessibleText';

/** A child's profile sheet. Signing out needs the parent's PIN, so a child cannot do it alone. */
export default function ChildMenu() {
  const j = useJariya();
  const { data: me } = useMe();
  const id = useActiveLearnerId();
  const name = me?.learners.find((l) => l.id === id)?.displayName;
  const isChildDevice = useIsChildDevice();
  const [asking, setAsking] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => (router.canDismiss() ? router.dismiss() : router.replace('/today'));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await childSignOut(pin);
      if (router.canDismiss()) router.dismissAll();
      router.replace('/today');
    } catch (e) {
      setPin('');
      setError(friendlyLockError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: j.card }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
        {name ? childDeviceText('greeting', { name }) : copy.profileMine}
      </Text>
      <Text style={[styles.note, { color: j.soft }]}>{childDeviceText('saved')}</Text>
      {isChildDevice && (config.quranLockEnabled || config.quranLockChildEnabled) && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.quranLockTitle}
          onPress={() => {
            // This menu is a sheet and Quran Lock is a full screen. Pushed while the sheet is up,
            // it opens underneath and the sheet stays on top of it, so the sheet closes first.
            if (router.canDismiss()) router.dismiss();
            router.push('/quran-lock');
          }}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: j.accent }]}>{copy.quranLockTitle}</Text>
        </Pressable>
      )}
      {asking ? (
        <View style={{ gap: 12 }}>
          <Text style={[styles.note, { color: j.ink }]}>{childDeviceText('parentNeeded')}</Text>
          <TextInput
            accessibilityLabel={copy.quranChildPinLabel}
            placeholder={copy.quranChildPinLabel}
            placeholderTextColor={j.muted}
            keyboardType="number-pad"
            secureTextEntry
            {...pinFieldProps}
            maxLength={6}
            value={pin}
            onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))}
            style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
          />
          {error && (
            <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>
              {error}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={familyText('signOut')}
            disabled={busy || !PIN_RE.test(pin)}
            onPress={() => void submit()}
            style={[styles.button, { backgroundColor: j.buttonFill, opacity: busy || !PIN_RE.test(pin) ? 0.5 : 1 }]}
          >
            <Text style={[styles.buttonText, { color: j.buttonInk }]}>{familyText('signOut')}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={childDeviceText('signOutParent')} onPress={() => setAsking(true)} style={styles.link}>
          <Text style={[styles.linkText, { color: j.accent }]}>{childDeviceText('signOutParent')}</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={copy.done} onPress={close} style={styles.link}>
        <Text style={[styles.linkText, { color: j.soft }]}>{copy.done}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24, gap: 14 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 24 },
  note: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Inter-Regular', fontSize: 17 },
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
