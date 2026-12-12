import { router } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId, useVerseByKey } from '../../api/queries';
import { copy } from '../../copy';
import { useLanguageCode } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { Column } from '../../ui/primitives/Column';
import { MushafAyah, MushafWordPreview } from '../teacher/MushafAyah';
import { RoundBack, leaveGrammar } from './GrammarHome';
import { practiceFor } from './practice';
import { HOME_AYAH, ROUTE, routeTally, waypointLabel, waypointStops, type Waypoint } from './route';
import { useFound } from './routeStore';
import { stopById, stopLocation, stopText, type Stop } from './stops';

const openStop = (stop: Stop) => router.push(`/practice/grammar-visit?id=${encodeURIComponent(stop.id)}&route=1`);

/**
 * The Madinah Route, Book 1 (ADR 0013): the course's lesson order, walked through the Mushaf.
 * The home ayah shows how much of a real ayah the Learner can now read; the trail lists every
 * lesson, always open; the Field Book keeps every word found, drawn from the Mushaf.
 */
export function GrammarRouteScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId() ?? null;
  const found = useFound(learnerId);
  const tally = routeTally(found);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const lang = useLanguageCode();
  return (
    <View style={[styles.screen, { backgroundColor: j.bg }]} testID="grammar-route">
      <ScrollView ref={scroll} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
        <Column wide style={styles.content}>
          <RoundBack onPress={leaveGrammar} />
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.grammarRouteTitle}
          </Text>
          <Text testID="route-tally" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
            {copy.grammarRouteFound(tally.found, tally.total)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.credit, { color: j.soft }]}>
            {copy.grammarRouteCredit}
          </Text>
          {lang !== 'en' ? (
            <Text testID="route-lang-note" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.credit, { color: j.soft }]}>
              {lang === 'ha' ? copy.visitHausaComing : copy.shownInEnglish}
            </Text>
          ) : null}
          <HomeAyah found={found} />
          <Card style={styles.card}>
            {ROUTE.map((w, i) => (
              <WaypointRow key={w.id} waypoint={w} found={found} first={i === 0} onCheckpoint={() => scroll.current?.scrollToEnd()} />
            ))}
          </Card>
          <FieldBook found={found} />
        </Column>
      </ScrollView>
    </View>
  );
}

/** The home ayah, with every word the Learner has found on the route lit and the rest dimmed. */
function HomeAyah({ found }: { found: readonly string[] }) {
  const j = useJariya();
  const verse = useVerseByKey(HOME_AYAH);
  if (!verse.data) return null;
  const words = verse.data.words.filter((w) => w.charType !== 'end');
  const lit = found
    .map(stopById)
    .filter((s): s is Stop => s !== undefined && s.verseKey === HOME_AYAH)
    .flatMap((s) => s.answer.map((p) => stopLocation(s, p)));
  const n = words.filter((w) => lit.includes(w.location)).length;
  return (
    <Card testID="route-home-ayah" style={styles.card}>
      <MushafAyah verse={verse.data} marked={lit} dimOthers={lit.length > 0} size={30} speakGloss />
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, styles.center, { color: j.soft }]}>
        {HOME_AYAH} · {copy.grammarRouteHomeAyah(n, words.length)}
      </Text>
    </Card>
  );
}

/** A found / not-found mark that differs in shape, not only colour. */
function Mark({ done }: { done: boolean }) {
  const j = useJariya();
  return done ? (
    <View style={[styles.mark, { backgroundColor: j.accent, borderColor: j.accent }]}>
      <Icon name="check" color={j.bg} size={14} />
    </View>
  ) : (
    <View style={[styles.mark, { borderColor: j.soft }]} />
  );
}

function WaypointRow({
  waypoint,
  found,
  first,
  onCheckpoint,
}: {
  waypoint: Waypoint;
  found: readonly string[];
  first: boolean;
  onCheckpoint: () => void;
}) {
  const j = useJariya();
  const lang = useLanguageCode();
  const stops = waypointStops(waypoint);
  const label = copy.grammarRouteLesson(waypointLabel(waypoint));
  return (
    <View
      testID={`route-${waypoint.id}`}
      style={[styles.waypoint, !first && { borderTopColor: j.cardBorder, borderTopWidth: StyleSheet.hairlineWidth }]}
    >
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.lesson, { color: j.soft }]}>
        {label}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.point, { color: j.ink }]}>
        {waypoint.point}
      </Text>
      {waypoint.kind === 'reuse' ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
          {copy.grammarRouteReuse}
        </Text>
      ) : null}
      {stops.map((stop) => {
        const done = found.includes(stop.id);
        const { text } = stopText(stop, lang);
        return (
          <Pressable
            key={stop.id}
            testID={`route-stop-${waypoint.id}-${stop.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${text.name}, ${stop.verseKey}, ${done ? copy.grammarRouteFoundMark : copy.grammarRouteNotFound}`}
            onPress={() => openStop(stop)}
            style={({ pressed }) => [styles.stopRow, pressed && styles.pressed]}
          >
            <Mark done={done} />
            <View style={styles.grow}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stopName, { color: j.ink }]}>
                {text.name}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
                {stop.graded ? stop.verseKey : `${stop.verseKey} · ${copy.visitDraftShort}`}
              </Text>
            </View>
            <Icon name="chevron" color={j.soft} size={18} />
          </Pressable>
        );
      })}
      {practiceFor(waypoint.id).length > 0 ? (
        <Pressable
          testID={`route-practice-${waypoint.id}`}
          accessibilityRole="button"
          accessibilityLabel={`${copy.routePracticeOpen}, ${label}`}
          onPress={() => router.push(`/practice/grammar-practice?wp=${encodeURIComponent(waypoint.id)}`)}
          style={({ pressed }) => [styles.stopRow, pressed && styles.pressed]}
        >
          <Icon name="dumbbell" color={j.accent} size={20} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stopName, styles.grow, { color: j.accent }]}>
            {copy.routePracticeOpen}
          </Text>
          <Icon name="chevron" color={j.soft} size={18} />
        </Pressable>
      ) : null}
      {waypoint.kind === 'none' ? <NoneRow text={copy.grammarRouteNone} /> : null}
      {(waypoint.none ?? []).map((part) => (
        <NoneRow key={part} text={`${part}: ${copy.grammarRouteNone}`} />
      ))}
      {waypoint.kind === 'checkpoint' ? (
        <Pressable
          testID="route-checkpoint"
          accessibilityRole="button"
          accessibilityLabel={copy.grammarRouteCheckpoint}
          onPress={onCheckpoint}
          style={({ pressed }) => [styles.stopRow, pressed && styles.pressed]}
        >
          <View style={[styles.mark, styles.square, { borderColor: j.ink }]} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stopName, styles.grow, { color: j.ink }]}>
            {copy.grammarRouteCheckpoint}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A part of a lesson with no clear Quran example: said plainly, never filled with an invented one. */
function NoneRow({ text }: { text: string }) {
  const j = useJariya();
  return (
    <View testID="route-none" style={styles.stopRow}>
      <View style={[styles.mark, styles.dotted, { borderColor: j.soft }]} />
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.grow, { color: j.soft }]}>
        {text}
      </Text>
    </View>
  );
}

/** Every word found on the route, drawn from the Mushaf with Quran Foundation's meaning. */
function FieldBook({ found }: { found: readonly string[] }) {
  const j = useJariya();
  const lang = useLanguageCode();
  const stops = found.map(stopById).filter((s): s is Stop => s !== undefined);
  return (
    <Card testID="route-field-book" style={styles.card}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.point, { color: j.ink }]}>
        {copy.grammarRouteFieldBook}
      </Text>
      {stops.length === 0 ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
          {copy.grammarRouteFieldBookEmpty}
        </Text>
      ) : (
        <View style={styles.book}>
          {stops.map((stop) => (
            <View key={stop.id} testID={`route-book-${stop.id}`} style={styles.specimen}>
              <MushafWordPreview verseKey={stop.verseKey} location={stopLocation(stop, stop.answer[0])} size={34} />
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.center, { color: j.soft }]}>
                {stopText(stop, lang).text.name} · {stop.verseKey}
              </Text>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 16 },
  title: { fontFamily: font.display, fontSize: 26, lineHeight: 32 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  credit: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  center: { textAlign: 'center' },
  card: { paddingHorizontal: 16, paddingVertical: 16, borderRadius: 24, gap: 12 },
  waypoint: { paddingVertical: 12, gap: 4 },
  lesson: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  point: { fontFamily: font.display, fontSize: 17, lineHeight: 23 },
  stopRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  stopName: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  square: { borderRadius: 4 },
  dotted: { borderStyle: 'dotted' },
  book: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' },
  specimen: { width: 132, alignItems: 'center', gap: 4 },
});
