import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  explainErrorKind,
  isExplainHidden,
  useExplainWord,
  useReportExplanation,
  useWordExplanation,
} from '../../api/explain';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useWordRoot } from '../../api/roots';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';

/**
 * "Explain this word": a short AI note on the word's root and form, only when the user asks.
 * Hidden for child mode, without a learner, before roots are imported, for words with no
 * dictionary form, and when the server has no AI key.
 */
export function WordExplainSection({ location }: { location: string }) {
  const j = useJariya();
  const { data: me } = useMe();
  const learnerId = useActiveLearnerId();
  const learner = me?.learners.find((l) => l.id === learnerId);
  // Shares the Root section's request; no data (not imported, or still loading) means no section.
  const { data: word } = useWordRoot(location);
  const allowed = !!learner && !learner.childMode && !!word?.lemma;

  const stored = useWordExplanation(location, allowed);
  const explain = useExplainWord(location);
  const report = useReportExplanation(location);

  if (!allowed || isExplainHidden(stored.error) || isExplainHidden(explain.error)) return null;
  if (stored.isPending) return <Shimmer width="100%" height={48} radius={24} />;

  const note = stored.data ?? explain.data ?? null;
  let body;
  if (note) {
    body = (
      <>
        <Text style={[styles.note, { color: j.ink }]}>{note.text}</Text>
        <Text style={[styles.caption, { color: j.muted }]}>{copy.explainSource}</Text>
        {report.isSuccess ? (
          <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: j.muted }]}>
            {copy.explainReported}
          </Text>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.explainReport}
              accessibilityState={{ disabled: report.isPending, busy: report.isPending }}
              disabled={report.isPending}
              onPress={() => report.mutate()}
              hitSlop={12}
              style={styles.report}
            >
              <Text style={[styles.reportText, { color: j.muted }]}>{copy.explainReport}</Text>
            </Pressable>
            {report.isError && (
              <Text accessibilityRole="alert" style={[styles.caption, { color: j.error }]}>
                {copy.explainReportFailed}
              </Text>
            )}
          </>
        )}
      </>
    );
  } else {
    const kind = explain.error ? explainErrorKind(explain.error) : null;
    const message =
      kind === 'limit'
        ? copy.explainLimit
        : kind === 'offline'
          ? explain.error?.message
          : kind === 'failed' || (explain.isSuccess && !explain.data)
            ? copy.explainFailed
            : null;
    const label = explain.isPending ? copy.explaining : copy.explainWord;
    body = (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: explain.isPending, busy: explain.isPending }}
          disabled={explain.isPending}
          onPress={() => explain.mutate()}
          style={[sheet.button, styles.explain, { borderColor: j.outline }]}
        >
          {explain.isPending && <ActivityIndicator color={j.ink} />}
          <Text style={[sheet.buttonText, { color: j.ink }]}>{label}</Text>
        </Pressable>
        {message && (
          <Text accessibilityRole="alert" style={[sheet.rowText, { color: j.error }]}>
            {message}
          </Text>
        )}
      </>
    );
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[sheet.label, { color: j.muted }]}>
        {copy.explainHeading}
      </Text>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  note: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  explain: { alignSelf: 'flex-start', borderWidth: 1.5 },
  report: { alignSelf: 'flex-start', minHeight: 24, justifyContent: 'center' },
  reportText: { fontFamily: 'Inter-Medium', fontSize: 13, textDecorationLine: 'underline' },
});
