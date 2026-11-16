import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useHifzDue } from '../../api/hifz';
import { useHifzSummary } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';

const CHIP_HEIGHT = 76;

function Chip({ value, label, accent = false }: { value: number; label: string; accent?: boolean }) {
  const j = useJariya();
  return (
    <Card style={styles.chip}>
      <View accessible accessibilityLabel={`${label}: ${value} ayat`}>
        <Text style={[styles.value, { color: accent ? j.accent : j.ink }]}>{value}</Text>
        <Text style={[styles.label, { color: j.soft }]}>{label}</Text>
      </View>
    </Card>
  );
}

function ChipPlaceholder() {
  return (
    <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.placeholder}>
       <Shimmer width="100%" height={CHIP_HEIGHT} radius={14} />
    </View>
  );
}

/** Memorized and Learning (from the summary) and Due today (from the due list); each source fails on its own. */
export function SummaryChips({ learnerId }: { learnerId: string | null }) {
  const summary = useHifzSummary(learnerId);
  const due = useHifzDue(learnerId);
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {summary.data ? (
          <>
            <Chip value={summary.data.memorized} label="Memorized" />
            <Chip value={summary.data.learning} label="Learning" accent />
          </>
        ) : (
          !summary.error && (
            <>
              <ChipPlaceholder />
              <ChipPlaceholder />
            </>
          )
        )}
        {due.data ? <Chip value={due.data.length} label="Due today" /> : !due.error && <ChipPlaceholder />}
      </View>
      {summary.error && <ErrorCard error={summary.error} message={copy.errorMemorize} onRetry={() => void summary.refetch()} />}
      {due.error && <ErrorCard error={due.error} message={copy.errorReview} onRetry={() => void due.refetch()} />}
    </View>
  );
}

/** "Start review (N due)", or disabled with "Nothing to review today". The due error shows in SummaryChips. */
export function ReviewButton({ learnerId }: { learnerId: string | null }) {
  const j = useJariya();
  const due = useHifzDue(learnerId);
  if (due.error) return null;
  if (!due.data) {
    return (
      <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.pad}>
        <Shimmer width="100%" height={52} radius={26} />
      </View>
    );
  }
  const n = due.data.length;
  const disabled = n === 0;
  return (
    <View style={styles.pad}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => router.push('/review')}
        style={({ pressed }) => [
          styles.button,
          disabled
            ? { borderColor: j.outline, borderWidth: 1 }
            : { backgroundColor: j.buttonFill, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={[styles.buttonText, { color: disabled ? j.soft : j.buttonInk }]}>
          {disabled ? 'Nothing to review today' : `Start review (${n} due)`}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20 },
  chip: { flexGrow: 1, flexBasis: 96, minHeight: CHIP_HEIGHT, padding: 14, justifyContent: 'center' },
  placeholder: { flexGrow: 1, flexBasis: 96 },
  value: { fontFamily: 'Fraunces-SemiBold', fontSize: 24 },
  label: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  pad: { paddingHorizontal: 20 },
  button: {
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
});
