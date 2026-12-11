import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useAskUstadh, useReportUstadh, type TutorAskResponse } from '../../api/teacher';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';

interface Props {
  learnerId: string | null;
  isAdult: boolean;
  verseKey: string;
  wordPos?: number | null;
  lang?: 'en' | 'ar' | 'ha';
}

/**
 * Adult-only (18+ opt-in) strictly grounded AI "Ustadh" panel (Q12-Q13 / ADR 0008).
 * Never renders for under_13 or 13_17 profiles; displays QF-mandated AI badge, verified DB
 * citations, and a 1-tap inaccuracy report button.
 */
export function UstadhSheet({ learnerId, isAdult, verseKey, wordPos = null, lang = 'en' }: Props) {
  const j = useJariya();
  const ask = useAskUstadh(learnerId);
  const report = useReportUstadh(learnerId);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<TutorAskResponse | null>(null);
  const [reported, setReported] = useState(false);

  if (!isAdult || !learnerId) return null;

  const submit = async () => {
    const q = question.trim();
    if (q.length < 3) return;
    void haptics.select();
    setReported(false);
    const res = await ask.mutateAsync({ verseKey, wordPos, question: q, lang });
    setReply(res);
  };

  const handleReport = async () => {
    if (!reply || reported) return;
    void haptics.tick();
    await report.mutateAsync({
      verseKey,
      wordPos,
      cacheKey: reply.cacheKey ?? null,
      reason: 'User flagged explanation via 1-tap inaccuracy report',
    });
    setReported(true);
  };

  return (
    <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]} testID="ustadh-sheet">
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.teacherUstadhTitle}
      </Text>
      <View style={styles.inputRow}>
        <TextInput
          value={question}
          onChangeText={setQuestion}
          placeholder={copy.teacherUstadhPlaceholder}
          placeholderTextColor={j.muted}
          style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
        />
        <Pressable
          accessibilityRole="button"
          disabled={ask.isPending}
          onPress={() => void submit()}
          style={[styles.sendBtn, { backgroundColor: j.buttonFill }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sendText, { color: j.buttonInk }]}>
            {copy.teacherUstadhSend}
          </Text>
        </Pressable>
      </View>

      {reply ? (
        <View style={[styles.replyBox, { backgroundColor: j.surface, borderColor: j.outline }]}>
          {reply.aiLabel ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.aiBadge, { color: j.goldText }]}>
              {copy.teacherUstadhAiBadge}
            </Text>
          ) : null}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.answer, { color: j.ink }]}>
            {reply.answer}
          </Text>
          {reply.citations.map((c, idx) => (
            <Text key={`${c.ref}-${idx}`} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.citation, { color: j.muted }]}>
              [{c.source}] {c.ref}: {c.fact}
            </Text>
          ))}
          {reply.canReport ? (
            <Pressable
              accessibilityRole="button"
              disabled={reported || report.isPending}
              onPress={() => void handleReport()}
              style={styles.reportBtn}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.reportText, { color: j.accent }]}>
                {reported ? copy.teacherUstadhReported : copy.teacherUstadhReport}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  title: { fontSize: 16, fontWeight: '700' },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontSize: 14 },
  sendBtn: { minHeight: 48, minWidth: 64, borderRadius: 12, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14 },
  sendText: { fontSize: 14, fontWeight: '700' },
  replyBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  aiBadge: { fontSize: 12, fontWeight: '700' },
  answer: { fontSize: 14, lineHeight: 20 },
  citation: { fontSize: 12, lineHeight: 17 },
  reportBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  reportText: { fontSize: 13, fontWeight: '600' },
});
