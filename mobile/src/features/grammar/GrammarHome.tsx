import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useGrammarHome } from './useGrammarScreens';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { Column } from '../../ui/primitives/Column';
import { LargeTitle } from '../../ui/LargeTitle';
import { Shimmer } from '../../ui/Shimmer';
import { EightPointStar } from './EightPointStar';
import { masteryOf, termColour, termFor } from './harakat';
import type { TopicRow } from './topics';
import { useStudyPrefs } from '../settings/studyPrefs';
import { useActiveLearnerId } from '../../api/queries';
import { useLanguageCode } from '../../i18n/store';
import { arabicLineHeight } from '../../theme/arabicLine';
import { ROOMS, stopById, stopText, stopsInRoom, type GalleryRoom, type Stop } from './stops';
import { usePinned } from './visitStore';
import { nextOnRoute, routeTally, waypointLabel } from './route';
import { useFound } from './routeStore';

/** Round 44 pt back button, as on the boards. */
export function RoundBack({ onPress, label = copy.readerBack }: { onPress: () => void; label?: string }) {
  const j = useJariya();
  return (
    <Pressable
      testID="grammar-back"
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.back, { backgroundColor: j.card, borderColor: j.cardBorder }, pressed && styles.pressed]}
    >
      <Icon name="back" color={j.ink} size={20} />
    </Pressable>
  );
}

/**
 * One topic row inside its level card: a numbered badge, the English title, the Arabic term under it
 * and the mastery line; a gold "Next" pill on the topic to learn next, then a chevron.
 * The term gains its harakat as the topic is learned: bare letters before it is started, vowelled in
 * the accent while under way, gold once mastered.
 */
function TopicRowView({ row, number, first }: { row: TopicRow; number: number; first: boolean }) {
  const j = useJariya();
  const arabicTerms = useStudyPrefs((s) => s.arabicTerms);
  const { topic, total, mastered, isNext, complete } = row;
  const mastery = masteryOf(row);
  const masteredLine = total > 0 ? copy.grammarMastered(mastered, total) : topic.transliteration;
  const label = [String(number), topic.title, masteredLine, isNext ? copy.grammarNext : null, complete ? copy.grammarCompleteBadge : null]
    .filter(Boolean)
    .join(', ');
  return (
    <Pressable
      testID={`grammar-topic-${topic.id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push(`/practice/grammar-topic?id=${encodeURIComponent(topic.id)}`)}
      style={({ pressed }) => [styles.row, !first && { borderTopColor: j.cardBorder, borderTopWidth: StyleSheet.hairlineWidth }, pressed && styles.pressed]}
    >
      <View style={[styles.badge, { backgroundColor: j.tintFill }]}>
        {complete ? (
          <EightPointStar size={18} color={j.gold} filled />
        ) : (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: j.tintInk }]}>
            {number}
          </Text>
        )}
      </View>
      <View style={styles.rowText}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {topic.title}
        </Text>
        {arabicTerms ? (
          <Text
            testID={`grammar-term-${topic.id}`}
            {...arabicA11y}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.arabic, { color: termColour(j, mastery) }]}
          >
            {termFor(topic.arabicTerm, mastery)}
          </Text>
        ) : null}
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mastered, { color: j.soft }]}>
          {masteredLine}
        </Text>
      </View>
      {isNext ? (
        <View style={[styles.nextPill, { backgroundColor: j.goldFaint }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.nextText, { color: j.goldText }]}>
            {copy.grammarNext}
          </Text>
        </View>
      ) : null}
      <Icon name="chevron" color={j.soft} size={20} />
    </Pressable>
  );
}

/** One card per level: the level name, then its topics as rows. */
function LevelCard({ testID, title, rows, offset }: { testID: string; title: string; rows: TopicRow[]; offset: number }) {
  const j = useJariya();
  if (rows.length === 0) return null;
  return (
    <Card testID={testID} style={styles.levelCard}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, styles.levelTitle, { color: j.ink }]}>
        {title}
      </Text>
      {rows.map((row, i) => (
        <TopicRowView key={row.topic.id} row={row} number={offset + i + 1} first={i === 0} />
      ))}
    </Card>
  );
}

/** A way into a practice mode inside a card: title, one line, chevron. */
export function CardLink({ testID, title, body, onPress, first }: { testID: string; title: string; body: string; onPress: () => void; first: boolean }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${body}`}
      onPress={onPress}
      style={({ pressed }) => [styles.linkRow, !first && { borderTopColor: j.cardBorder, borderTopWidth: StyleSheet.hairlineWidth }, pressed && styles.pressed]}
    >
      <View style={styles.rowText}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, { color: j.ink }]}>
          {title}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.linkBody, { color: j.soft }]}>
          {body}
        </Text>
      </View>
      <Icon name="chevron" color={j.soft} size={20} />
    </Pressable>
  );
}

/** One Stop as a row: its plain name, the ayah it is met in, a draft tag, a chevron. */
function StopRow({ stop, first }: { stop: Stop; first: boolean }) {
  const lang = useLanguageCode();
  const { text } = stopText(stop, lang);
  const body = stop.graded ? `${stop.verseKey} · ${text.term}` : `${stop.verseKey} · ${text.term} · ${copy.visitDraftShort}`;
  return (
    <CardLink
      testID={`grammar-stop-${stop.id}`}
      title={text.name}
      body={body}
      onPress={() => router.push(`/practice/grammar-visit?id=${encodeURIComponent(stop.id)}`)}
      first={first}
    />
  );
}

const ROOM_TITLE: Record<GalleryRoom, () => string> = {
  fatihah: () => copy.grammarRoomFatihah,
  doing: () => copy.grammarRoomDoing,
  things: () => copy.grammarRoomThings,
  little: () => copy.grammarRoomLittle,
};

/**
 * Look closer (ADR 0012): the rooms of Stops, each a real ayah, Al-Fātiḥah first. A Stop opens a
 * Visit: find the word, see it lit, then the idea named.
 */
function Gallery() {
  const j = useJariya();
  return (
    <View style={styles.wrap} testID="grammar-gallery">
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: j.soft }]}>
        {copy.grammarGalleryHint}
      </Text>
      {ROOMS.map((room) => (
        <Card key={room} testID={`grammar-room-${room}`} style={styles.levelCard}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, styles.levelTitle, { color: j.ink }]}>
            {ROOM_TITLE[room]()}
          </Text>
          {stopsInRoom(room).map((stop, i) => (
            <StopRow key={stop.id} stop={stop} first={i === 0} />
          ))}
        </Card>
      ))}
    </View>
  );
}

/** "Your labels": the Stops the Learner kept, in the order kept. Hidden until one is kept. */
function Labels() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const pinned = usePinned(learnerId ?? null);
  const stops = pinned.map(stopById).filter((s): s is Stop => s !== undefined);
  if (stops.length === 0) return null;
  return (
    <Card testID="grammar-labels" style={styles.levelCard}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, styles.levelTitle, { color: j.ink }]}>
        {copy.grammarLabelsTitle}
      </Text>
      {stops.map((stop, i) => (
        <StopRow key={stop.id} stop={stop} first={i === 0} />
      ))}
    </Card>
  );
}

/** Back to wherever Grammar was opened from; Learn when it was opened cold (a link). */
/**
 * The Madinah Route on Grammar Home (ADR 0013): the credit, how far the Learner has come, the next
 * Stop on the route (a suggestion, never a gate) and the way into the whole route.
 */
function RouteCard() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const found = useFound(learnerId ?? null);
  const tally = routeTally(found);
  const next = nextOnRoute(found);
  const lang = useLanguageCode();
  return (
    <Card testID="grammar-route-card" style={styles.levelCard}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, { color: j.ink }]}>
        {copy.grammarRouteTitle}
      </Text>
      <Text testID="grammar-route-tally" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.linkBody, { color: j.soft }]}>
        {copy.grammarRouteFound(tally.found, tally.total)}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.credit, { color: j.soft }]}>
        {copy.grammarRouteCredit}
      </Text>
      {next ? (
        <CardLink
          testID="grammar-route-next"
          title={copy.grammarRouteContinue}
          body={`${copy.grammarRouteLesson(waypointLabel(next.waypoint))} · ${stopText(next.stop, lang).text.name}`}
          onPress={() => router.push(`/practice/grammar-visit?id=${encodeURIComponent(next.stop.id)}&route=1`)}
          first
        />
      ) : (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.linkBody, { color: j.ink }]}>
          {copy.grammarRouteComplete}
        </Text>
      )}
      <CardLink
        testID="grammar-route-open"
        title={copy.grammarRouteOpen}
        body={copy.grammarRouteFieldBook}
        onPress={() => router.push('/practice/grammar-route' as never)}
        first={false}
      />
    </Card>
  );
}

export function leaveGrammar() {
  if (router.canGoBack()) router.back();
  else router.replace('/learn' as never);
}

/**
 * Grammar home (`/practice/grammar`): Look closer first — the rooms of Stops, each a real ayah —
 * then the labels the Learner kept, then practice by topic: the Mixed card and the topics that have
 * questions on the Mushaf, numbered in teaching order.
 */
export function GrammarHome() {
  const j = useJariya();
  const view = useGrammarHome();
  const count =
    view.status === 'ready' ? [...view.rows.beginner, ...view.rows.intermediate].filter((r) => r.total > 0).length : 0;
  return (
    <View testID="grammar-home" style={styles.screen}>
      <LargeTitle
        title={copy.grammarHomeTitle}
        top={<RoundBack onPress={leaveGrammar} />}
      >
        <Column wide style={styles.content}>
          <RouteCard />
          <Gallery />
          <Labels />
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
            {copy.grammarPractiseTitle}
          </Text>
          {count > 0 ? <Text style={[styles.sub, { color: j.soft }]}>{copy.grammarHomeSub(count)}</Text> : null}
          <GrammarTopics view={view} />
        </Column>
      </LargeTitle>
    </View>
  );
}

function GrammarTopics({ view }: { view: ReturnType<typeof useGrammarHome> }) {
  const j = useJariya();

  if (view.status === 'error') {
    return (
      <View style={styles.message}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.messageText, { color: j.soft }]}>
          {copy.grammarLoadError}
        </Text>
        <ActionButton label={copy.grammarRetry} variant="filled" onPress={view.retry} />
      </View>
    );
  }
  if (view.status === 'loading') {
    return (
      <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar" style={styles.wrap}>
        <Shimmer width="100%" height={88} radius={16} />
        <Shimmer width="100%" height={88} radius={16} />
        <Shimmer width="100%" height={88} radius={16} />
      </View>
    );
  }

  // Topics with nothing on the Mushaf yet have nothing to practise: they are left out.
  const rows = {
    beginner: view.rows.beginner.filter((r) => r.total > 0),
    intermediate: view.rows.intermediate.filter((r) => r.total > 0),
  };
  return (
    <View style={styles.wrap}>
      <Card testID="grammar-mixed-card" style={styles.levelCard}>
        <CardLink
          testID="grammar-mixed"
          title={copy.grammarMixedTitle}
          body={copy.grammarMixedBody}
          onPress={() => router.push('/practice/grammar-drill?mixed=1')}
          first
        />
      </Card>
      <LevelCard testID="grammar-level-beginner" title={copy.grammarBeginner} rows={rows.beginner} offset={0} />
      <LevelCard
        testID="grammar-level-intermediate"
        title={copy.grammarIntermediate}
        rows={rows.intermediate}
        offset={rows.beginner.length}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  content: { gap: 16, paddingTop: 4, paddingBottom: 32 },
  section: { fontFamily: font.display, fontSize: 20, lineHeight: 26, marginHorizontal: 4, marginTop: 8 },
  sub: { fontFamily: font.ui, fontSize: 15, lineHeight: 22, marginHorizontal: 4 },
  wrap: { gap: 16 },
  pressed: { opacity: 0.85 },
  levelCard: { paddingHorizontal: 16, paddingVertical: 16, borderRadius: 24 },
  cardTitle: { fontFamily: font.display, fontSize: 17, lineHeight: 22 },
  levelTitle: { paddingBottom: 12 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: font.uiSemiBold, fontSize: 16 },
  rowText: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  // Grammar terms are not Quran text: the plain Arabic UI font, never a Mushaf face.
  arabic: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 16, lineHeight: arabicLineHeight(16), writingDirection: 'rtl', alignSelf: 'flex-start' },
  mastered: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  nextPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  nextText: { fontFamily: font.uiSemiBold, fontSize: 12 },
  linkRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  credit: { fontFamily: font.ui, fontSize: 13, lineHeight: 19, marginTop: 8, marginBottom: 4 },
  linkBody: { fontFamily: font.ui, fontSize: 14, lineHeight: 20, marginTop: 4 },
  message: { gap: 16, paddingVertical: 16 },
  messageText: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 26, textAlign: 'center' },
});
