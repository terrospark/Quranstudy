import { useIsFocused } from 'expo-router';
import { router } from '../../navigation/router';
import { useCallback, useMemo, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';
import { useFatihahJourney, useTeacherFeed } from '../../api/teacher';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { REVIEW_ROUTE } from '../lessons/LearnPathList';
import { SlateCard } from '../teacher/SlateCard';
import { AyahKnots } from './AyahKnots';
import { DipCard } from './DipCard';
import { dyeColors, dyeStates, type DyeState } from './dyedPage';
import { freshAyahs, useDyeSeen } from './dyeSeen';
import { FatihahDyedPage } from './FatihahDyedPage';
import { JOURNEY_VERSE_KEYS } from './journeyKeys';
import { blend } from '../../theme/contrast';

const EMPTY = new Map<string, DyeState>();
const NONE: string[] = [];
const NO_FRESH = new Set<string>();

/**
 * The Learn tab: Al-Fātiḥah, the first page of the Mushaf, dyed ayah by ayah as the Learner
 * understands it, the seven knots of the dyer's thread, and the next dip with the Malam.
 */
export function FatihahLearn({ learnerId }: { learnerId: string }) {
  const j = useJariya();
  const journey = useFatihahJourney(learnerId);
  const feed = useTeacherFeed(learnerId);
  const seen = useDyeSeen((s) => s.seen[learnerId] ?? NONE);
  const markSeen = useDyeSeen((s) => s.markSeen);
  const [picked, setPicked] = useState<string | null>(null);

  const states = useMemo(() => (journey.data ? dyeStates(journey.data) : EMPTY), [journey.data]);
  const done = useMemo(
    () => (journey.data?.ayahs ?? []).filter((a) => a.state === 'done').map((a) => a.verseKey),
    [journey.data],
  );
  // Seen is read once per journey: the ayat to dye now stay the same while they rise.
  // Dyed only while the Learn tab is on screen: an ayah finished in a lesson rises when the Learner comes back.
  const focused = useIsFocused();
  const fresh = useMemo(() => (focused ? freshAyahs(done, seen) : NO_FRESH), [done, focused]); // eslint-disable-line react-hooks/exhaustive-deps
  const onDyed = useCallback(() => {
    // The rise is drawn, so say it too: each newly understood ayah, once.
    for (const k of [...fresh].sort()) AccessibilityInfo.announceForAccessibility(copy.fatihahAyahSet(Number(k.split(':')[1])));
    markSeen(learnerId, done);
  }, [markSeen, learnerId, done, fresh]);
  const thread = dyeColors({ ink: j.ink, card: blend(j.card, j.bg), dark: j.dark, highContrast: j.highContrast }).thread;

  const current = journey.data?.current ?? null;
  const selected = picked ?? current;
  const complete = Boolean(journey.data) && current === null;

  return (
    <View style={styles.stack}>
      <FatihahDyedPage states={states} fresh={fresh} onDyed={onDyed} />

      {journey.data ? (
        <AyahKnots states={states} selected={selected} onSelect={setPicked} thread={thread} />
      ) : journey.isError ? (
        <Card style={styles.card}>
          <Text style={[styles.body, { color: j.ink }]}>{copy.fatihahPageUnavailable}</Text>
          <ActionButton label={copy.retry} variant="tinted" onPress={() => void journey.refetch()} />
        </Card>
      ) : (
        <ActivityIndicator accessibilityLabel={copy.grammarLoading} color={j.accent} />
      )}

      {complete && picked === null ? <DyedCloth surahsNext={Boolean(journey.data?.surahs?.length)} /> : null}
      {selected && journey.data ? (
        <DipCard
          key={selected}
          learnerId={learnerId}
          verseKey={selected}
          state={states.get(selected) ?? 'later'}
          total={JOURNEY_VERSE_KEYS.length}
        />
      ) : null}

      {feed.data?.slate ? (
        <SlateCard key={feed.data.slate.verseKey} learnerId={learnerId} verseKey={feed.data.slate.verseKey} />
      ) : null}
    </View>
  );
}

/** After the seventh ayah: ways to keep the dye fast, and on to the prayer surahs below (ADR 0029). */
function DyedCloth({ surahsNext }: { surahsNext: boolean }) {
  const j = useJariya();
  return (
    <Card style={styles.card} testID="dyed-cloth">
      <Text style={[styles.title, { color: j.ink }]}>{copy.fatihahDyedTitle}</Text>
      <Text style={[styles.body, { color: j.soft }]}>{copy.fatihahDyedBody}</Text>
      {surahsNext ? (
        <Text style={[styles.body, { color: j.ink }]} testID="dyed-cloth-next">{copy.fatihahDyedNext}</Text>
      ) : null}
      <View style={styles.actions}>
        <ActionButton label={copy.fatihahOpenReview} variant="filled" onPress={() => router.push(REVIEW_ROUTE as never)} />
        <ActionButton label={copy.fatihahReadOn} variant="tinted" onPress={() => router.push('/reader/2' as never)} />
      </View>
    </Card>
  );
}

/** A guest sees the same real page, undyed, and can tap any word for its meaning. */
export function FatihahGuest() {
  const j = useJariya();
  return (
    <View style={styles.stack}>
      <FatihahDyedPage states={EMPTY} />
      <Card style={styles.card} testID="fatihah-guest">
        <Text style={[styles.title, { color: j.ink }]}>{copy.fatihahGuestTitle}</Text>
        <Text style={[styles.body, { color: j.soft }]}>{copy.fatihahGuestBody}</Text>
        <ActionButton label={copy.fatihahGuestCta} variant="filled" onPress={() => router.push('/sign-in' as never)} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8, paddingHorizontal: 20 },
  card: { padding: 18, gap: 12 },
  title: { fontFamily: font.display, fontSize: 21, lineHeight: 27 },
  body: { fontFamily: font.ui, fontSize: 15, lineHeight: 22 },
  actions: { gap: 8 },
});
