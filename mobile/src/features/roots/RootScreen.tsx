import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isRootsUnavailable, useRoot, type RootDetail } from '../../api/roots';
import { ApiError } from '../../api/errors';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { RootAyahRow } from './RootAyahRow';

type Item =
  | { kind: 'form'; key: string; form: RootDetail['forms'][number] }
  | { kind: 'ayah'; key: string; location: string; verseKey: string };

const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/read'));

/** Every place a root appears, grouped by the form of the word. */
export function RootScreen({ letters }: { letters: string }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { data, error, isPending, refetch } = useRoot(letters);

  const items = useMemo<Item[]>(
    () =>
      (data?.forms ?? []).flatMap((form, i) => [
        { kind: 'form' as const, key: `form-${i}`, form },
        ...form.occurrences.map((o) => ({
          kind: 'ayah' as const,
          key: o.location,
          location: o.location,
          verseKey: o.verseKey,
        })),
      ]),
    [data],
  );

  const renderItem = useCallback<ListRenderItem<Item>>(
    ({ item }) =>
      item.kind === 'form' ? (
        <View style={styles.form}>
          <Text accessibilityLanguage="ar" style={[styles.lemma, { color: j.ink }]}>{item.form.lemma ?? ''}</Text>
          <View style={styles.formText}>
            <Text style={[styles.formLabel, { color: j.ink }]}>
              {item.form.gloss ? `${item.form.formLabel} · ${item.form.gloss}` : item.form.formLabel}
            </Text>
            <Text style={[styles.count, { color: j.muted }]}>{copy.countTimes(item.form.count)}</Text>
          </View>
        </View>
      ) : (
        <RootAyahRow location={item.location} verseKey={item.verseKey} />
      ),
    [j.ink, j.muted],
  );

  let header;
  let body;
  if (data) {
    header = (
      <View style={styles.title}>
        <Text accessibilityRole="header" accessibilityLanguage="ar" style={[styles.letters, { color: j.ink }]}>
          {data.letters.split('').join(' ')}
        </Text>
        {data.meaning.length > 0 && (
          <Text style={[styles.meaning, { color: j.ink }]}>{data.meaning.join(' · ')}</Text>
        )}
        <Text style={[styles.counts, { color: j.muted }]}>
          {copy.rootCounts(data.occurrences, data.forms.length)}
        </Text>
      </View>
    );
  } else if (error && isRootsUnavailable(error)) {
    body = <Text style={[styles.note, { color: j.soft }]}>{copy.rootsUnavailable}</Text>;
  } else if (error) {
    body = <ErrorCard error={error} message={error instanceof ApiError && error.status === 404 ? error.message : copy.errorWord} onRetry={() => void refetch()} />;
  } else if (isPending) {
    body = <Shimmer width="100%" height={160} radius={16} />;
  }

  return (
    <View style={[styles.root, { backgroundColor: j.bg, paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
        <Text style={[styles.backText, { color: j.accent }]}>‹ Back</Text>
      </Pressable>
      {data ? (
        <FlashList
          testID="root-list"
          data={items}
          keyExtractor={(i) => i.key}
          renderItem={renderItem}
          getItemType={(i) => i.kind}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        />
      ) : (
        <View style={styles.pad}>{body}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  back: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: 20,
    alignSelf: 'flex-start',
  },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  pad: { padding: 20 },
  title: { paddingHorizontal: 20, paddingBottom: 16, gap: 6 },
  letters: {
    fontFamily: 'AmiriQuran',
    fontSize: 56,
    lineHeight: 104,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  meaning: { fontFamily: 'Sora-SemiBold', fontSize: 20, textAlign: 'center' },
  counts: { fontFamily: 'Inter-Regular', fontSize: 15, textAlign: 'center' },
  note: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 24 },
  form: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
    minHeight: 56,
  },
  lemma: {
    fontFamily: 'AmiriQuran',
    fontSize: 28,
    lineHeight: 56,
    writingDirection: 'rtl',
  },
  formText: { flex: 1, gap: 2 },
  formLabel: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  count: { fontFamily: 'Inter-Regular', fontSize: 14 },
});
