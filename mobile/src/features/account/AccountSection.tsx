import { router } from '../../navigation/router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { confirmAction } from '../../platform/confirm';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { exportMyData, useDeleteAccount, useRevokeConsent } from '../../api/account';
import { appleCodeForDeletion } from '../auth/appleSignIn';
import { useConsent } from '../../api/family';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { useLearner } from '../../state/learner';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { copy } from '../../copy';
import { destructiveButton } from '../../ui/destructive';
import { SfSymbol } from '../../ui/native/Symbol';
import { SettingsGroup, SettingsRow } from '../../ui/SettingsGroup';
import { RippleLoader } from '../../ui/ripple/RippleLoader';

const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function AccountSection() {
  const j = useJariya();
  const me = useMe();
  const activeId = useActiveLearnerId();
  const consent = useConsent();
  const revoke = useRevokeConsent();
  const del = useDeleteAccount();
  const setLearner = useLearner((s) => s.setLearner);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<Error | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // State updates are async, so two taps in one frame would both pass a `busy` check.
  const exportFlight = useRef(false);
  const withdrawFlight = useRef(false);
  const deleteFlight = useRef(false);

  const doExport = async () => {
    if (exportFlight.current) return;
    exportFlight.current = true;
    setExporting(true);
    setExportError(null);
    try {
      await exportMyData();
    } catch (e) {
      setExportError(e instanceof Error ? e : new Error(copy.accountExportError));
      void haptics.warn();
    } finally {
      exportFlight.current = false;
      setExporting(false);
    }
  };

  const doWithdraw = async () => {
    if (withdrawFlight.current) return;
    withdrawFlight.current = true;
    setWithdrawError(null);
    const learners = me.data?.learners ?? [];
    const activeIsChild = learners.some((l) => l.id === activeId && l.kind === 'child');
    const adult = learners.find((l) => l.kind === 'self');
    // Move to the adult first, so the revoke's cache cleanup never leaves the tabs
    // refetching a deleted child. Nothing is restored on failure: the adult is always valid.
    if (activeIsChild) {
      // Playback must not cross profiles.
      usePlayer.getState().stop();
      setLearner(adult?.id ?? null);
    }
    try {
      await revoke.mutateAsync();
      void haptics.select();
    } catch (e) {
      setWithdrawError(message(e, copy.accountWithdrawError));
      void haptics.warn();
    } finally {
      withdrawFlight.current = false;
    }
  };

  const confirmWithdraw = () =>
    confirmAction({
      title: copy.accountWithdrawTitle,
      body: copy.accountWithdrawBody,
      cancel: copy.cancel,
      confirm: copy.accountWithdrawConfirm,
      destructive: true,
      onConfirm: () => void doWithdraw(),
    });

  const doDelete = async () => {
    if (deleteFlight.current) return;
    deleteFlight.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      const apple = await appleCodeForDeletion();
      // Closing Apple's sheet means "not now": nothing is deleted.
      if (apple.status === 'cancelled') return;
      // On success the reset signs out, which swaps this screen for Sign in.
      await del.mutateAsync(apple.status === 'code' ? apple.code : undefined);
    } catch (e) {
      setDeleteError(message(e, copy.accountDeleteError));
      void haptics.warn();
    } finally {
      deleteFlight.current = false;
      setDeleting(false);
    }
  };

  const ready = typed.trim() === 'DELETE' && !deleting;

  const icon = (name: Parameters<typeof SfSymbol>[0]['name']) => <SfSymbol name={name} color={j.accent} size={20} />;
  const delButton = destructiveButton(j, ready);

  return (
    <>
      <SettingsGroup title={copy.settingsFamilyAccount}>
        <SettingsRow icon={icon('profiles')} label={copy.settingsFamily} onPress={() => router.navigate('/family')} />
        <View>
          <SettingsRow
            icon={icon('download')}
            label={copy.accountDownload}
            onPress={() => void doExport()}
            disabled={exporting}
            busy={exporting}
          />
          {exportError && <ErrorCard error={exportError} onRetry={() => void doExport()} />}
        </View>
        {consent.data === 'confirmed' && (
          <View>
            <SettingsRow
              icon={icon('shield')}
              label={copy.accountWithdraw}
              hint={copy.accountWithdrawHint}
              onPress={confirmWithdraw}
              busy={revoke.isPending}
              disabled={revoke.isPending}
            />
            {withdrawError && (
              <Text accessibilityRole="alert" style={[styles.hint, { color: j.error }]}>
                {withdrawError}
              </Text>
            )}
          </View>
        )}
      </SettingsGroup>

      <SettingsGroup title={copy.settingsDanger}>
        <View style={styles.danger}>
          <SettingsRow
            icon={<SfSymbol name="trash" color={j.error} size={20} />}
            label={copy.accountDelete}
            tone="danger"
            hint={copy.accountDeleteHint}
          />
          <TextInput
            accessibilityLabel={copy.accountDeleteTypeLabel}
            placeholder="DELETE"
            placeholderTextColor={j.muted}
            autoCapitalize="none"
            autoCorrect={false}
            value={typed}
            onChangeText={setTyped}
            style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
          />
          {deleteError && (
            <Text accessibilityRole="alert" style={[styles.hint, { color: j.error }]}>
              {deleteError}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.accountDelete}
            accessibilityState={{ disabled: !ready, busy: deleting }}
            disabled={!ready}
            onPress={() => void doDelete()}
            style={[styles.button, delButton.button]}
          >
            {deleting ? (
              <RippleLoader size={24} />
            ) : (
              <Text style={[styles.buttonText, { color: delButton.ink }]}>{copy.accountDeleteEverything}</Text>
            )}
          </Pressable>
        </View>
      </SettingsGroup>
    </>
  );
}

const styles = StyleSheet.create({
  // Rows carry their own 16 pt side padding; these blocks sit beside them in the card.
  danger: { gap: 10, paddingBottom: 14, paddingHorizontal: 16 },
  hint: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, paddingHorizontal: 16, paddingBottom: 8 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Inter-Regular', fontSize: 16 },
  button: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
});
