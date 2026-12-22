import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from '../../navigation/router';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useVerses } from '../../api/queries';
import type { Verse } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { readingStyleColors } from '../../theme/readingStyles';
import { withAlpha } from '../../theme/contrast';
import { AR } from '../grammar/arabicFace';
import { sheet } from './sheetStyles';
import { uthmanicHafsText } from './uthmanicHafsText';
import { useReaderSettings } from './readerSettings';
import { TAJWEED_RULES, parseTajweed, tajweedColour, type TajweedRule, type TajweedSegment } from './tajweed';
import { quranLtr } from '../../ui/quranDirection';

const EXAMPLES_SHOWN = 12;

type Example = { location: string; segments: TajweedSegment[] };

/** Each rule's words in the surah, in reading order. A word counts once for a rule however often it is marked. */
function wordsByRule(verses: readonly Verse[] | undefined): Map<TajweedRule, Example[]> {
  const found = new Map<TajweedRule, Example[]>();
  for (const verse of verses ?? []) {
    for (const word of verse.words ?? []) {
      if (!word.textTajweed) continue;
      const segments = parseTajweed(word.textTajweed);
      const rules = new Set<TajweedRule>();
      for (const segment of segments) if (segment.rule) rules.add(segment.rule);
      for (const rule of rules) {
        const list = found.get(rule) ?? [];
        list.push({ location: word.location, segments });
        found.set(rule, list);
      }
    }
  }
  return found;
}

/**
 * A colour key for the rules marked in Uthmani and Naskh reader text. Opened from a surah, each
 * colour says how many words there carry it, and a tap lists them; a word opens its own sheet.
 */
export function TajweedLegend({ chapter }: { chapter?: number }) {
  const j = useJariya();
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  const page = readingStyleColors(readerStyle, j);
  const { data: verses } = useVerses(chapter ?? 0);
  const byRule = useMemo(() => wordsByRule(verses), [verses]);
  const [open, setOpen] = useState<TajweedRule | null>(null);
  const counted = chapter !== undefined && verses !== undefined;
  return (
    <ScrollView contentContainerStyle={[sheet.body, { backgroundColor: page.background }]} testID="tajweed-legend">
      <Text accessibilityRole="header" style={[sheet.heading, { color: page.heading }]}>{copy.tajweedLegendTitle}</Text>
      {counted && <Text style={[styles.hint, { color: page.text }]}>{copy.tajweedTapHint}</Text>}
      <View style={styles.list}>
        {TAJWEED_RULES.map(({ rule, name, description, example }) => {
          const colour = tajweedColour(rule, readerStyle, page.background);
          const words = byRule.get(rule) ?? [];
          const expanded = open === rule && words.length > 0;
          const card = (
            <>
              <View
                accessibilityElementsHidden
                style={[
                  styles.specimenBadge,
                  {
                    backgroundColor: withAlpha(colour, 0.14),
                    borderColor: withAlpha(colour, 0.35),
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: colour }]} />
                <Text
                  accessibilityElementsHidden
                  accessibilityLanguage="ar"
                  style={[styles.specimenText, { color: colour }]}
                >
                  {example}
                </Text>
              </View>
              <View style={styles.ruleBody}>
                <Text style={[styles.ruleName, { color: page.heading }]}>{name}</Text>
                <Text style={[styles.ruleDesc, { color: page.text }]}>{description}</Text>
                {counted && (
                  <Text testID={`tajweed-count-${rule}`} style={[styles.count, { color: words.length ? colour : page.text }]}>
                    {words.length ? copy.tajweedInSurah(words.length) : copy.tajweedNoneHere}
                  </Text>
                )}
              </View>
            </>
          );
          const frame = { borderColor: withAlpha(colour, 0.28), backgroundColor: withAlpha(colour, 0.06) };
          return (
            <View key={rule} testID={`tajweed-rule-${rule}`} style={[styles.ruleCard, frame]}>
              {counted && words.length > 0 ? (
                <Pressable
                  testID={`tajweed-open-${rule}`}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => {
                    void haptics.select();
                    setOpen(expanded ? null : rule);
                  }}
                  style={styles.ruleRow}
                >
                  {card}
                </Pressable>
              ) : (
                <View style={styles.ruleRow}>{card}</View>
              )}
              {expanded && (
                <View testID={`tajweed-words-${rule}`} style={styles.words}>
                  {words.slice(0, EXAMPLES_SHOWN).map(({ location, segments }) => {
                    const [surah, ayah] = location.split(':');
                    return (
                      <Pressable
                        key={location}
                        testID={`tajweed-word-${rule}-${location}`}
                        accessibilityRole="button"
                        accessibilityLabel={`${surah}:${ayah}`}
                        onPress={() => {
                          void haptics.tick();
                          router.push(`/reader/word?loc=${location}` as never);
                        }}
                        style={[styles.word, { borderColor: withAlpha(colour, 0.35), backgroundColor: page.background }]}
                      >
                        <Text accessibilityLanguage="ar" style={[styles.wordText, { color: page.text }]}>
                          {segments.map((segment, at) => (
                            <Text key={at} style={segment.rule === rule ? { color: colour } : undefined}>
                              {uthmanicHafsText(segment.text)}
                            </Text>
                          ))}
                        </Text>
                        <Text style={[styles.wordRef, { color: page.text }]}>{`${surah}:${ayah}`}</Text>
                      </Pressable>
                    );
                  })}
                  {words.length > EXAMPLES_SHOWN && (
                    <Text style={[styles.more, { color: page.text }]}>{copy.tajweedMore(words.length - EXAMPLES_SHOWN)}</Text>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  hint: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, marginBottom: 10 },
  ruleCard: {
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  count: { fontFamily: 'Inter-SemiBold', fontSize: 12, marginTop: 2 },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  word: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  // A page glyph has one colour, so a word coloured by rule is the same text in the Hafs face.
  wordText: { fontFamily: 'UthmanicHafs', fontSize: 22, lineHeight: 38, textAlign: 'center' },
  wordRef: { fontFamily: 'Inter-Regular', fontSize: 11, opacity: 0.75 },
  more: { fontFamily: 'Inter-Regular', fontSize: 12, alignSelf: 'center', opacity: 0.75 },
  specimenBadge: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  // A letter on its own is not Quran, so it wears the lesson face.
  specimenText: {
    fontFamily: AR,
    fontSize: 22,
    lineHeight: 46,
    textAlign: 'center',
  },
  ruleBody: {
    flex: 1,
    gap: 3,
  },
  ruleName: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
  },
  ruleDesc: {
    fontFamily: 'Inter-Regular',
    fontSize: 13,
    lineHeight: 19,
  },
});
