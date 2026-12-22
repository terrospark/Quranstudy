import { QuranText } from '../../ui/QuranText';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { router } from '../../navigation/router';
import { isRootsUnavailable, useRoot, useWordRoot } from '../../api/roots';
import { useRootThread } from '../reader/rootThread';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';
import { grammarTerm } from './grammarTerms';
import { wordPageText } from './wordPageText';

/**
 * A word's root, what it means, the word's form and meaning, two related words from the same root
 * and how often the root appears. All of it comes from the Quranic Arabic Corpus; nothing is generated.
 */
export function WordRootSection({ location }: { location: string }) {
  const j = useJariya();
  const { data, error, isPending } = useWordRoot(location);

  // Before the server has the data there is simply no Root section: nothing to retry.
  if (error && isRootsUnavailable(error)) return null;
  // Offline or any other failure: the sheet keeps its meaning and actions, and says so in one calm line.
  if (error) return <Text style={[sheet.rowText, { color: j.soft }]}>{copy.rootsUnavailable}</Text>;
  if (isPending || !data) return <Shimmer width="100%" height={96} radius={16} />;
  if (!data.root) return <Text style={[sheet.rowText, { color: j.soft }]}>{copy.noRoot}</Text>;

  const { letters, meaning, occurrences } = data.root;
  const meanings = data.meanings ?? [];
  const siblings = data.siblings ?? [];
  return (
    <View testID="word-root-card" style={[styles.card, { backgroundColor: j.goldFaint }]}>
      <View style={styles.rootRow}>
        <Text style={[sheet.rowText, styles.count, { color: j.ink }]}>{copy.countTimes(occurrences)}</Text>
        <QuranText accessibilityLanguage="ar" style={[styles.letters, { color: j.ink }]}>{letters.split('').join(' ')}</QuranText>
      </View>
      {meaning.length > 0 && (
        <Text style={[sheet.rowText, { color: j.ink }]}>{copy.rootMeaning(meaning)}</Text>
      )}
      <ThreadLine location={location} letters={letters} />
      <Text style={[sheet.rowText, { color: j.ink }]}>
        {meanings.length > 0 ? copy.thisWordMeans(grammarTerm(data.formLabel), meanings) : copy.thisWord(grammarTerm(data.formLabel))}
      </Text>
      {siblings.length > 0 && (
        <View style={styles.related}>
          <View style={styles.shajarahHeader}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
              {copy.relatedWords}
            </Text>
            <Text style={[styles.shajarahBadge, { color: j.accent }]}>
              {wordPageText('rootFamily')}
            </Text>
          </View>
          <View style={styles.siblingGrid}>
            {siblings.map((s) => (
              <View
                key={s.lemma}
                style={[styles.siblingCard, { borderColor: j.outline, backgroundColor: j.surface }]}
                accessible
                accessibilityLabel={`${s.lemma}, ${s.meaning}`}
              >
                <QuranText accessibilityLanguage="ar" style={[styles.relatedArabic, { color: j.ink }]}>
                  {s.lemma}
                </QuranText>
                <Text style={[sheet.rowText, styles.relatedMeaning, { color: j.ink }]}>
                  {s.meaning}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.seeRootWords(occurrences)}
        onPress={() => router.push(`/root/${encodeURIComponent(letters)}`)}
        style={[styles.seeAll, { backgroundColor: j.buttonFill }]}
      >
        <Text style={[sheet.buttonText, styles.seeAllText, { color: j.buttonInk }]}>{copy.seeRootWords(occurrences)}</Text>
      </Pressable>
    </View>
  );
}

/**
 * How many of the root's words are in this word's surah; when the reader lit the thread from this word,
 * it says they are lit up above. Waits silently for the root's list, and says nothing if it cannot come.
 */
function ThreadLine({ location, letters }: { location: string; letters: string }) {
  const j = useJariya();
  const lit = useRootThread((s) => s.loc === location);
  const forms = useRoot(letters).data?.forms;
  const chapter = location.split(':')[0];
  if (!forms || !chapter) return null;
  const inSurah = new Set(
    forms.flatMap((f) => f.occurrences.filter((o) => o.verseKey.split(':')[0] === chapter).map((o) => o.location)),
  ).size;
  if (inSurah === 0) return null;
  return (
    <Text testID="word-root-thread" style={[sheet.rowText, styles.thread, { color: j.ink }]}>
      {copy.rootInSurah(inSurah, lit)}
    </Text>
  );
}

const styles = StyleSheet.create({
  thread: { fontFamily: 'Inter-SemiBold' },
  sectionTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  card: { padding: 16, gap: 8, borderRadius: 20 },
  rootRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  count: { flexShrink: 1 },
  letters: {
    fontFamily: 'AmiriQuran',
    fontSize: 40,
    lineHeight: 80,
    writingDirection: 'rtl',
  },
  seeAll: { minHeight: 50, borderRadius: 25, paddingHorizontal: 20, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  seeAllText: { textAlign: 'center' },
  related: { gap: 8, marginTop: 4 },
  shajarahHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  shajarahBadge: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  siblingGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  siblingCard: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  relatedRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  relatedArabic: { fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 40, writingDirection: 'rtl' },
  relatedMeaning: { flex: 1 },
});
