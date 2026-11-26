import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { router } from 'expo-router';
import { isRootsUnavailable, useWordRoot } from '../../api/roots';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';

/**
 * A word's root, what it means, the word's form and meaning, two related words from the same root
 * and how often the root appears. All of it comes from the Quranic Arabic Corpus; nothing is generated.
 */
export function WordRootSection({ location }: { location: string }) {
  const j = useJariya();
  const { data, error, isPending, refetch } = useWordRoot(location);

  // Before the server has the data there is simply no Root section: nothing to retry.
  if (error && isRootsUnavailable(error)) return null;
  if (error) return <ErrorCard error={error} message={copy.errorWord} onRetry={() => void refetch()} />;
  if (isPending || !data) return <Shimmer width="100%" height={96} radius={16} />;
  if (!data.root) return <Text style={[sheet.rowText, { color: j.soft }]}>{copy.noRoot}</Text>;

  const { letters, meaning, occurrences, forms } = data.root;
  const meanings = data.meanings ?? [];
  const siblings = data.siblings ?? [];
  return (
    <Glass testID="word-root-card" style={styles.card}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>Root</Text>
      <Text accessibilityLanguage="ar" style={[styles.letters, { color: j.ink }]}>{letters.split('').join(' ')}</Text>
      {meaning.length > 0 && (
        <Text style={[sheet.rowText, { color: j.ink }]}>{copy.rootMeaning(meaning)}</Text>
      )}
      <Text style={[sheet.rowText, { color: j.muted }]}>
        {meanings.length > 0 ? copy.thisWordMeans(data.formLabel, meanings) : copy.thisWord(data.formLabel)}
      </Text>
      {siblings.length > 0 && (
        <View style={styles.related}>
          <View style={styles.shajarahHeader}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
              {copy.relatedWords}
            </Text>
            <Text style={[styles.shajarahBadge, { color: j.accent }]}>
              {`Root Family (Shajarah)`}
            </Text>
          </View>
          <View style={styles.siblingGrid}>
            {siblings.map((s) => (
              <View
                key={s.lemma}
                style={[styles.siblingCard, { borderColor: j.outline, backgroundColor: j.goldFaint }]}
                accessible
                accessibilityLabel={`${s.lemma}, ${s.meaning}`}
              >
                <Text accessibilityLanguage="ar" style={[styles.relatedArabic, { color: j.ink }]}>
                  {s.lemma}
                </Text>
                <Text style={[sheet.rowText, styles.relatedMeaning, { color: j.ink }]}>
                  {s.meaning}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
      <Text style={[sheet.rowText, { color: j.muted }]}>{copy.appearsTimes(occurrences, forms)}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.seeAll}
        onPress={() => router.push(`/root/${encodeURIComponent(letters)}`)}
        style={[sheet.button, styles.seeAll, { borderColor: j.outline }]}
      >
        <Text style={[sheet.buttonText, { color: j.ink }]}>{copy.seeAll}</Text>
      </Pressable>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 8, borderRadius: 20 },
  sectionTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  letters: {
    fontFamily: 'AmiriQuran',
    fontSize: 40,
    lineHeight: 80,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  seeAll: { alignSelf: 'flex-start', borderWidth: 1.5 },
  related: { gap: 8, marginTop: 4 },
  shajarahHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  shajarahBadge: { fontFamily: 'Inter-SemiBold', fontSize: 12, textTransform: 'uppercase' },
  siblingGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  siblingCard: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  relatedRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  relatedArabic: { fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 40, writingDirection: 'rtl' },
  relatedMeaning: { flex: 1 },
});
