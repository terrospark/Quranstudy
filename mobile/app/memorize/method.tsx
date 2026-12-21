import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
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
import { SurahStartChooser } from '../../src/features/methods/SurahStartChooser';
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

/** True when the link says nothing about the surah (as the Memorize tab's "Learn new ayat" row does). */
const isBlank = (v: Param): boolean => {
  const text = Array.isArray(v) ? v[0] : v;
  return text === undefined || text.trim() === '';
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
 * the session opens straight away. With no surah in the link the learner chooses the surah and first
 * ayah here; a surah that is not 1-114 sends the learner back to Memorize.
 */
export default function MemorizeMethodRoute() {
  const params = useLocalSearchParams<{ chapter?: string; from?: string; to?: string; method?: string; portion?: string; daily?: string }>();
  const learnerId = useActiveLearnerId();
  const [picked, setPicked] = useState<{ method: MethodId; verseKeys: string[] } | null>(null);
  const [start, setStart] = useState({ chapter: 1, from: 1 });

  const choosing = isBlank(params.chapter);
  const chapter = wholeNumber(params.chapter, 1);
  const validChapter = choosing ? start.chapter : chapter !== null && chapter <= 114 ? chapter : null;
  const from = choosing ? start.from : (wholeNumber(params.from, 1) ?? 1);
  const to = wholeNumber(params.to, 1);
  const method = methodFrom(params.method);
  const planPortion = wholeNumber(params.portion, 0) ?? undefined;
  // A run opened from today's Daily Portion; its ayat are counted when it ends.
  const daily = wholeNumber(params.daily, 1) === 1;
  const verses = useVerses(validChapter ?? 0);
  const count = verses.data?.length;

  const allowed = inMvp('memorizationMethods') && !!learnerId && validChapter !== null;
  const pastEnd = !choosing && count !== undefined && from > count;
  const leave = !allowed || pastEnd;

  const exit = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/memorize')), []);
  useEffect(() => {
    if (leave) router.replace('/memorize');
  }, [leave]);
  if (leave || !learnerId || validChapter === null) return null;

  // While choosing, the chooser stays on screen as the surah changes; the picker waits for the ayat.
  if (!verses.data && !choosing) {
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

  const session = picked ?? (method && verses.data ? { method, verseKeys: portionKeys(verses.data, from, to, method) } : null);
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
        daily={daily}
        onClose={exit}
      />
    );
  }
  return (
    <Frame onClose={exit}>
      {choosing ? (
        <SurahStartChooser chapter={start.chapter} from={start.from} onChange={(c, f) => setStart({ chapter: c, from: f })} />
      ) : null}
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
