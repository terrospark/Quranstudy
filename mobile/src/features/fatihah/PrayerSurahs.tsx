import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFatihahJourney, type JourneySurah } from '../../api/teacher';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { blend } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { AyahKnots } from './AyahKnots';
import { DipCard } from './DipCard';
import { dyeColors, dyeStates } from './dyedPage';
import { doneCount, surahName, surahUnderWay } from './prayerSurahs';

/**
 * Light up my prayer (ADR 0029): after Al-Fātiḥah, the short surahs a Learner already recites, each
 * learnt ayah by ayah with the Malam. They choose the surah, because only they know which one is on
 * their tongue every day; inside it the ayat go in order. Nothing is drawn while the server does not
 * know these surahs yet.
 */
export function PrayerSurahs({ learnerId }: { learnerId: string }) {
  const j = useJariya();
  const surahs = useFatihahJourney(learnerId).data?.surahs;
  const [picked, setPicked] = useState<number | null>(null);
  if (!surahs?.length) return null;

  const open = surahs.some((s) => s.open);
  const chosen = open ? (surahs.find((s) => s.chapter === picked) ?? surahUnderWay(surahs)) : null;
  return (
    <View style={styles.stack} testID="prayer-surahs">
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.prayerTitle}
      </Text>
      <Text style={[styles.body, { color: j.soft }]} testID="prayer-line">
        {open ? copy.prayerOpen : copy.prayerClosed}
      </Text>
      {open ? (
        <Card>
          {surahs.map((s, i) => (
            <SurahRow
              key={s.chapter}
              surah={s}
              first={i === 0}
              selected={s.chapter === chosen?.chapter}
              onPress={() => {
                void haptics.select();
                setPicked(s.chapter);
              }}
            />
          ))}
        </Card>
      ) : null}
      {chosen ? <SurahThread key={chosen.chapter} learnerId={learnerId} surah={chosen} /> : null}
    </View>
  );
}

function SurahRow({ surah, first, selected, onPress }: { surah: JourneySurah; first: boolean; selected: boolean; onPress: () => void }) {
  const j = useJariya();
  const name = surahName(surah.chapter);
  const line = countLine(surah);
  return (
    <Pressable
      testID={`prayer-surah-${surah.chapter}`}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${line}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.outline },
        selected ? { backgroundColor: j.bg } : null,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.name, { color: selected ? j.accent : j.ink }]}>{name}</Text>
      <Text style={[styles.count, { color: j.soft }]}>{line}</Text>
      {selected ? <Icon name="check" size={16} color={j.accent} /> : null}
    </Pressable>
  );
}

function countLine(surah: JourneySurah): string {
  return surah.current === null ? copy.prayerWhole : copy.prayerKnots(doneCount(surah), surah.ayahs.length);
}

/** The chosen surah as knots on the dyer's thread, with the ayah to learn next under it. */
function SurahThread({ learnerId, surah }: { learnerId: string; surah: JourneySurah }) {
  const j = useJariya();
  const [picked, setPicked] = useState<string | null>(null);
  const states = dyeStates(surah);
  const selected = picked ?? surah.current ?? surah.ayahs[0]?.verseKey ?? null;
  const thread = dyeColors({ ink: j.ink, card: blend(j.card, j.bg), dark: j.dark, highContrast: j.highContrast }).thread;
  return (
    <>
      <AyahKnots
        keys={surah.ayahs.map((a) => a.verseKey)}
        states={states}
        selected={selected}
        onSelect={setPicked}
        thread={thread}
        count={countLine(surah)}
        onPage={false}
      />
      {selected ? (
        <DipCard
          key={selected}
          learnerId={learnerId}
          verseKey={selected}
          state={states.get(selected) ?? 'later'}
          total={surah.ayahs.length}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14, paddingTop: 12, paddingHorizontal: 20 },
  title: { fontFamily: font.display, fontSize: 21, lineHeight: 27 },
  body: { fontFamily: font.ui, fontSize: 15, lineHeight: 22 },
  row: { minHeight: 52, paddingHorizontal: 18, paddingVertical: 10, gap: 2, justifyContent: 'center' },
  name: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  count: { fontFamily: font.ui, fontSize: 14, lineHeight: 19 },
  pressed: { opacity: 0.6 },
});
