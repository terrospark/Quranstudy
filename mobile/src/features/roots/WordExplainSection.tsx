import { useEffect, useRef } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  explainErrorKind,
  isExplainHidden,
  useExplainedNote,
  useExplainPartial,
  useExplainWord,
  useIsExplaining,
  useReportExplanation,
} from '../../api/explain';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useWordRoot } from '../../api/roots';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { sheet } from '../reader/sheetStyles';

/**
 * Tells VoiceOver about text that appears after the sheet opened: the tapped control is replaced,
 * so nothing would be read otherwise. What is there on open is read with the sheet.
 */
function useAnnounce(text: string | null | undefined) {
  const last = useRef(text);
  useEffect(() => {
    if (text && text !== last.current) AccessibilityInfo.announceForAccessibility(text);
    last.current = text;
  }, [text]);
}

/**
 * "Explain this word": a short AI note on the word's root and form, only when the user asks.
 * Nothing is fetched on open; a tap asks the server, which returns a stored note for free.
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

  const explained = useExplainedNote(location);
  const explain = useExplainWord(location);
  // The note as the model writes it: shown in place of the button, so the wait is visible.
  const partial = useExplainPartial(location).trim();
  // Also true for a request sent before the sheet was closed and opened again: no second tap.
  const explaining = useIsExplaining(location) || explain.isPending;
  const report = useReportExplanation(location);

  const note = explained ?? explain.data ?? null;
  const kind = explain.error ? explainErrorKind(explain.error) : null;
  const message = note
    ? null
    : kind === 'limit'
      ? copy.explainLimit
      : kind === 'offline'
        ? explain.error?.message
        : kind === 'failed' || (explain.isSuccess && !explain.data)
          ? copy.explainFailed
          : null;
  const reportMessage = report.isSuccess
    ? copy.explainReported
    : report.isError
      ? copy.explainReportFailed
      : null;
  useAnnounce(allowed ? note?.text : null);
  useAnnounce(allowed ? message : null);
  useAnnounce(allowed && note ? reportMessage : null);

  if (!allowed || isExplainHidden(explain.error)) return null;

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
  } else if (partial) {
    body = (
      <>
        <Text style={[styles.note, { color: j.ink }]}>{partial}</Text>
        <Text style={[styles.caption, { color: j.muted }]}>{copy.explainWriting}</Text>
      </>
    );
  } else {
    const label = explaining ? copy.explaining : copy.explainWord;
    body = (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: explaining, busy: explaining }}
          disabled={explaining}
          onPress={() => explain.mutate()}
          style={[sheet.button, styles.explain, { borderColor: j.outline }]}
        >
          {explaining && <ActivityIndicator color={j.ink} />}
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
