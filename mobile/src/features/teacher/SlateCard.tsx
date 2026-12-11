import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSlate } from '../../api/teacher';
import { useVerseByKey } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { buildRenderBack } from './ayahLesson';
import { ReadBack } from './ReadBack';

interface Props {
  learnerId: string | null;
  verseKey: string;
}

/**
 * The slate (lawḥ, ADR 0009): an ayah the Learner read back on an earlier day, offered again to
 * read back from memory. A clean reading washes it; a slip keeps it for another day. It is never
 * required, and it shows nothing until Quran Foundation's verse has loaded.
 */
export function SlateCard({ learnerId, verseKey }: Props) {
  const j = useJariya();
  const verse = useVerseByKey(verseKey);
  const slate = useSlate(learnerId);
  const [open, setOpen] = useState(false);
  const [washed, setWashed] = useState<boolean | null>(null);
  const readBack = useMemo(() => (verse.data ? buildRenderBack(verse.data) : null), [verse.data]);

  if (!verse.data || !readBack) return null;

  return (
    <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]} testID="teacher-slate">
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.goldText }]}>
        {copy.teacherSlateTitle}
      </Text>
      {washed !== null ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft }]}>
          {washed ? copy.teacherSlateWashed : copy.teacherSlateKept}
        </Text>
      ) : open ? (
        <ReadBack
          verse={verse.data}
          readBack={readBack}
          onDone={({ slips }) => {
            const clean = slips === 0;
            setWashed(clean);
            slate.mutate({ verseKey, kind: 'recall', clean });
          }}
        />
      ) : (
        <>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft }]}>
            {copy.teacherSlateHint}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpen(true)}
            style={[styles.btn, { backgroundColor: j.buttonFill }]}
            testID="teacher-slate-open"
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
              {copy.teacherReadBack}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  title: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  hint: { fontSize: 15, lineHeight: 22 },
  btn: { borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  btnText: { fontSize: 16, fontWeight: '700' },
});
