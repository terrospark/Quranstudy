import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId, useVerses } from '../../src/api/queries';
import { copy } from '../../src/copy';
import { Loading } from '../../src/features/hifzTest/HifzTestSession';
import { MethodPicker, portionKeys } from '../../src/features/methods/MethodPicker';
import { MethodSession } from '../../src/features/methods/MethodSession';
import { portionKey } from '../../src/features/methods/methodProgress';
import { METHOD_SIZE, type MethodId } from '../../src/features/methods/methods';
import { inMvp } from '../../src/features/mvp';
import { useJariya } from '../../src/theme/theme';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Icon } from '../../src/ui/icons';

type Param = string | string[] | undefined;

/** A whole number from a link, at least `min`; anything else is null. */
const wholeNumber = (v: Param, min: number): number | null => {
  const text = Array.isArray(v) ? v[0] : v;
  const n = text === undefined || text.trim() === '' ? NaN : Number(text);
  return Number.isInteger(n) && n >= min ? n : null;
};

const methodFrom = (v: Param): MethodId | null => {
  const text = Array.isArray(v) ? v[0] : v;
  return text !== undefined && Object.prototype.hasOwnProperty.call(METHOD_SIZE, text) ? (text as MethodId) : null;
};

function Frame({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onClose} style={styles.close}>
          <Icon name="close" color={j.ink} size={22} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
          {copy.methodsTitle}
        </Text>
        <View style={styles.close} />
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>{children}</ScrollView>
    </View>
  );
}

/**
 * Learn new ayat: choose a method for the ayat from `from`, then walk them. With `method` in the link
 * the session opens straight away. Anything unusable in the link sends the learner back to Memorize.
 */
export default function MemorizeMethodRoute() {
  const params = useLocalSearchParams<{ chapter?: string; from?: string; to?: string; method?: string; portion?: string }>();
  const learnerId = useActiveLearnerId();
  const [picked, setPicked] = useState<{ method: MethodId; verseKeys: string[] } | null>(null);

  const chapter = wholeNumber(params.chapter, 1);
  const validChapter = chapter !== null && chapter <= 114 ? chapter : null;
  const from = wholeNumber(params.from, 1) ?? 1;
  const to = wholeNumber(params.to, 1);
  const method = methodFrom(params.method);
  const planPortion = wholeNumber(params.portion, 0) ?? undefined;
  const verses = useVerses(validChapter ?? 0);
  const count = verses.data?.length;

  const allowed = inMvp('memorizationMethods') && !!learnerId && validChapter !== null;
  const pastEnd = count !== undefined && from > count;
  const leave = !allowed || pastEnd;

  const exit = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/memorize')), []);
  useEffect(() => {
    if (leave) router.replace('/memorize');
  }, [leave]);
  if (leave || !learnerId || validChapter === null) return null;

  if (!verses.data) {
    return (
      <Frame onClose={exit}>
        {verses.isError ? (
          <ErrorCard error={new Error(copy.errorMemorize)} message={copy.errorMemorize} onRetry={() => void verses.refetch()} />
        ) : (
          <Loading />
        )}
      </Frame>
    );
  }

  const session = picked ?? (method ? { method, verseKeys: portionKeys(verses.data, from, to, method) } : null);
  // The session draws its own header with the close button. It reads its props once, so another
  // learner, method or portion is a new session.
  if (session && session.verseKeys.length > 0) {
    return (
      <MethodSession
        key={`${learnerId}|${session.method}|${portionKey(session.verseKeys)}`}
        learnerId={learnerId}
        method={session.method}
        chapter={validChapter}
        verseKeys={session.verseKeys}
        planPortion={planPortion}
        onClose={exit}
      />
    );
  }
  return (
    <Frame onClose={exit}>
      <MethodPicker chapter={validChapter} from={from} to={to} onPick={(m, verseKeys) => setPicked({ method: m, verseKeys })} />
    </Frame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 52 },
  close: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24, textAlign: 'center' },
  body: { gap: 16, paddingTop: 8 },
});
