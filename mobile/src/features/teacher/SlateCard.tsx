import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSlate } from '../../api/teacher';
import { useVerseByKey } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAlloColors } from './Allo';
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
      {open ? (
        <>
          <ReadBack
            verse={verse.data}
            readBack={readBack}
            progressKey={`slate:${learnerId}`}
            washed={washed === true}
            onDone={({ slips }) => {
              const clean = slips === 0;
              setWashed(clean);
              slate.mutate({ verseKey, kind: 'recall', clean });
            }}
          />
          {washed !== null ? (
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.hint, { color: j.soft, textAlign: 'center' }]}
              accessibilityLiveRegion="polite"
            >
              {washed ? copy.teacherSlateWashed : copy.teacherSlateKept}
            </Text>
          ) : null}
        </>
      ) : (
        <>
          <View style={styles.invite}>
            <LeaningSlate />
            <View style={styles.inviteText}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.ink }]}>
                {copy.teacherSlateInvite}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
                {copy.teacherSlateHint}
              </Text>
            </View>
          </View>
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

/** A small allo stood against the wall: the Learner's slate, waiting. Decorative only. */
function LeaningSlate() {
  const c = useAlloColors();
  return (
    <Svg width={44} height={64} viewBox="0 0 44 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect x={14} y={2} width={16} height={10} rx={5} fill={c.wood} stroke={c.edge} strokeWidth={1} transform="rotate(-8 22 32)" />
      <Rect x={4} y={9} width={36} height={52} rx={7} fill={c.wood} stroke={c.edge} strokeWidth={1} transform="rotate(-8 22 32)" />
      {[22, 30, 38, 46].map((y) => (
        <Path key={y} d={`M10 ${y} H34`} stroke={c.rule} strokeWidth={1.2} transform="rotate(-8 22 32)" />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  invite: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  inviteText: { flex: 1, gap: 4 },
  small: { fontSize: 13, lineHeight: 19 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  title: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  hint: { fontSize: 15, lineHeight: 22 },
  btn: { borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  btnText: { fontSize: 16, fontWeight: '700' },
});
