import { QuranText } from '../../ui/QuranText';
import { router } from '../../navigation/router';
import { Pressable, StyleSheet } from 'react-native';
import { isRootsUnavailable, useWordRoot } from '../../api/roots';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';

/** A compact link from this lemma to its shared Quranic root. */
export function WordRootLink({ location }: { location: string }) {
  const j = useJariya();
  const { data, error, isPending, refetch } = useWordRoot(location);

  if (error && isRootsUnavailable(error)) return null;
  if (error) return <ErrorCard error={error} message={copy.errorWord} onRetry={() => void refetch()} />;
  if (isPending) return <Shimmer width="100%" height={68} radius={18} />;
  if (!data?.root) return null;

  const { letters, forms } = data.root;
  const label = `Root: ${letters.split('').join(' ')} · ${forms} ${forms === 1 ? 'word' : 'words'}`;
  return (
    <Glass style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}. Open root details`}
        onPress={() => router.push(`/root/${encodeURIComponent(letters)}`)}
        style={styles.button}
      >
        <Text style={[styles.label, { color: j.muted }]}>Root</Text>
        <QuranText accessibilityLanguage="ar" style={[styles.letters, { color: j.ink }]}>
          {letters.split('').join('  ')}
        </QuranText>
        <Text style={[styles.count, { color: j.soft }]}>{forms} {forms === 1 ? 'word' : 'words'}</Text>
        <Text style={[styles.chevron, { color: j.accent }]}>›</Text>
      </Pressable>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18 },
  button: { minHeight: 60, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  label: { fontFamily: 'Inter-Medium', fontSize: 14 },
  letters: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: 40, writingDirection: 'rtl' },
  count: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 14 },
  chevron: { fontFamily: 'Inter-SemiBold', fontSize: 24 },
});
