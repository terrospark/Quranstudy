import { QuranText } from '../../ui/QuranText';
import { useEffect } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import {
  useActiveLearnerId,
  useRecitation,
  useVerses,
} from "../../api/queries";
import { usePlayer } from "../../audio/player";
import { copy } from "../../copy";
import { usePlayback } from "../../state/playback";
import { arabicLineHeight } from "../../theme/arabicLine";
import { useJariya } from "../../theme/theme";
import { Icon } from "../../ui/icons";
import { useReaderSettings } from "../reader/readerSettings";
import { MemorizeReciterChip } from "../memorize/MemorizeReciterChip";
import { useMemorizeReciter } from "../memorize/memorizeReciter";
import { listenBounds, listenPrefs } from "./listenPrefs";
import type { MethodStep } from "./methods";

interface ListenStepProps {
  step: MethodStep;
  chapter: number;
  onNext: () => void;
}

/**
 * A listen step: the step's ayat as the API returns them, and Play, which recites that range with
 * the step's repeats. Next is always open (a child may already know the ayat). The player stops
 * when the step is left.
 */
export function ListenStep({ step, chapter, onNext }: ListenStepProps) {
  const j = useJariya();
  const reciterId = useMemorizeReciter((s) => s.id);
  const reciterKind = useMemorizeReciter((s) => s.kind);
  const reciterSource = useMemorizeReciter((s) => s.source);
  const fontScale = useReaderSettings((s) => s.fontScale);
  const recitation = useRecitation(
    reciterId,
    chapter,
    reciterKind,
    reciterSource,
  );
  const verses = useVerses(chapter);
  const learnerId = useActiveLearnerId();
  const base = usePlayback((s) => s.prefsFor(learnerId));

  // Leaving the step or the screen must not leave a recitation running behind it.
  useEffect(() => () => usePlayer.getState().stop(), []);

  const shown = (verses.data ?? []).filter((v) =>
    step.verseKeys.includes(v.verseKey),
  );
  const ayahs = recitation.data;
  const canPlay = !!ayahs && ayahs.length > 0;

  const play = () => {
    if (!ayahs) return;
    void usePlayer.getState().playChapter(chapter, ayahs, step.verseKeys[0], {
      range: "custom",
      bounds: { custom: listenBounds(step) },
      prefs: listenPrefs(step, base),
    });
  };
  const next = () => {
    usePlayer.getState().stop();
    onNext();
  };

  return (
    <View style={styles.root}>
      <Text style={[styles.title, { color: j.soft }]}>{copy.methodListen}</Text>
      <ScrollView contentContainerStyle={styles.verses}>
        {shown.map((v) => (
          <QuranText
            key={v.verseKey}
            accessibilityLanguage="ar"
            style={[
              styles.arabic,
              {
                color: j.ink,
                fontSize: 30 * fontScale,
                lineHeight: arabicLineHeight(30 * fontScale),
              },
            ]}
          >
            {v.textUthmani}
          </QuranText>
        ))}
      </ScrollView>
      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.play}
          accessibilityState={{ disabled: !canPlay }}
          disabled={!canPlay}
          onPress={play}
          style={[styles.play, { borderColor: canPlay ? j.accent : j.outline }]}
        >
          <Icon name="play" color={canPlay ? j.accent : j.muted} size={22} />
        </Pressable>
        <MemorizeReciterChip />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.methodNext}
        onPress={next}
        style={[styles.next, { backgroundColor: j.buttonFill }]}
      >
        <Text style={[styles.nextText, { color: j.buttonInk }]}>
          {copy.methodNext}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 16 },
  title: { fontFamily: "Inter-Medium", fontSize: 15, lineHeight: 20 },
  verses: { gap: 14 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  arabic: {
    fontFamily: "AmiriQuran",
    writingDirection: "rtl",
    textAlign: "right",
  },
  play: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 20,
    borderRadius: 24,
    borderWidth: 1.5,
    alignSelf: "flex-start",
    alignItems: "center",
    justifyContent: "center",
  },
  next: {
    minHeight: 48,
    paddingHorizontal: 28,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  nextText: { fontFamily: "Inter-SemiBold", fontSize: 16 },
});
