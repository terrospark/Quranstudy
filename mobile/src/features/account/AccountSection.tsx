import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { exportMyData, useDeleteAccount, useRevokeConsent } from '../../api/account';
import { useConsent } from '../../api/family';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { useLearner } from '../../state/learner';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { RippleLoader } from '../../ui/ripple/RippleLoader';

const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

function Row({
  label,
  hint,
  onPress,
  color,
  disabled,
  busy,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
  busy?: boolean;
}) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled}
      onPress={onPress}
      style={styles.row}
    >
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: color ?? j.ink }]}>{label}</Text>
        {hint && <Text style={[styles.hint, { color: j.soft }]}>{hint}</Text>}
      </View>
      {busy && <RippleLoader size={24} />}
    </Pressable>
  );
}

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
      setExportError(e instanceof Error ? e : new Error('Could not export your data.'));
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
      setWithdrawError(message(e, 'Could not withdraw consent.'));
      void haptics.warn();
    } finally {
      withdrawFlight.current = false;
    }
  };

  const confirmWithdraw = () =>
    Alert.alert('Withdraw consent?', 'All child profiles and their progress will be deleted.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Withdraw', style: 'destructive', onPress: () => void doWithdraw() },
    ]);

  const doDelete = async () => {
    if (deleteFlight.current) return;
    deleteFlight.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      // On success the reset signs out, which swaps this screen for Sign in.
      await del.mutateAsync();
    } catch (e) {
      setDeleteError(message(e, 'Could not delete your account.'));
      void haptics.warn();
    } finally {
      deleteFlight.current = false;
      setDeleting(false);
    }
  };

  const ready = typed.trim() === 'DELETE' && !deleting;

  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={[styles.heading, { color: j.ink }]}>
        Account
      </Text>
      <Glass style={styles.card}>
        <Row label="Profiles" onPress={() => router.navigate('/family')} />
        <Row label="Download my data" onPress={() => void doExport()} disabled={exporting} busy={exporting} />
        {exportError && <ErrorCard error={exportError} onRetry={() => void doExport()} />}
        {consent.data === 'confirmed' && (
          <>
            <Row
              label="Withdraw parental consent"
              hint="Deletes all child profiles and their progress"
              onPress={confirmWithdraw}
              busy={revoke.isPending}
              disabled={revoke.isPending}
            />
            {withdrawError && (
              <Text accessibilityRole="alert" style={[styles.hint, { color: j.error }]}>
                {withdrawError}
              </Text>
            )}
          </>
        )}
        <Row label="Privacy policy" onPress={() => router.push('/account/privacy')} />
        <Row label="About & credits" onPress={() => router.push('/account/about')} />
      </Glass>

      <Glass style={styles.card}>
        <Text style={[styles.rowLabel, { color: j.error }]}>Delete my account</Text>
        <Text style={[styles.hint, { color: j.soft }]}>
          This permanently deletes your account, every profile and all progress. It cannot be undone. Type DELETE to
          confirm.
        </Text>
        <TextInput
          accessibilityLabel="Type DELETE to confirm"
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
          accessibilityLabel="Delete my account"
          accessibilityState={{ disabled: !ready, busy: deleting }}
          disabled={!ready}
          onPress={() => void doDelete()}
          style={[styles.button, { borderColor: j.error, opacity: ready ? 1 : 0.4 }]}
        >
          {deleting ? (
            <RippleLoader size={24} />
          ) : (
            <Text style={[styles.buttonText, { color: j.error }]}>Delete everything</Text>
          )}
        </Pressable>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14, marginTop: 28 },
  heading: { fontFamily: 'Sora-SemiBold', fontSize: 20, marginHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 16, gap: 10 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: 'Inter-Medium', fontSize: 16 },
  hint: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Inter-Regular', fontSize: 16 },
  button: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    paddingHorizontal: 20,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
});
