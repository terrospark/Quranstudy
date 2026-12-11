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
import { inMvp } from '../mvp';
import { useStudyPrefs } from '../settings/studyPrefs';
import { useGrammarCatalog } from '../../api/grammar';
import { fieldMarkItems, fieldMarks } from '../teacher/fieldMarks';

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
function CardLink({ testID, title, body, onPress, first }: { testID: string; title: string; body: string; onPress: () => void; first: boolean }) {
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

/**
 * "Met in Al-Fātiḥah": the Field Marks (ADR 0011), in ayah order, each opening the topic of its
 * first curated item. A mark whose items the catalog no longer serves is left out.
 */
function FatihahCard() {
  const j = useJariya();
  const catalog = useGrammarCatalog();
  const marks = fieldMarks()
    .map((m) => ({ mark: m, items: fieldMarkItems(m, catalog.data) }))
    .filter((x) => x.items.length > 0);
  if (marks.length === 0) return null;
  return (
    <Card testID="grammar-fatihah" style={styles.levelCard}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, styles.levelTitle, { color: j.ink }]}>
        {copy.grammarFatihahTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.linkBody, { color: j.soft, marginTop: 0 }]}>
        {copy.grammarFatihahHint}
      </Text>
      {marks.map(({ mark, items }, i) => (
        <CardLink
          key={mark.verseKey}
          testID={`grammar-fatihah-${mark.verseKey}`}
          title={mark.title}
          body={`${copy.grammarMetIn(Number(mark.verseKey.split(':')[1]))} · ${mark.term}`}
          onPress={() => router.push(`/practice/grammar-topic?id=${encodeURIComponent(items[0]!.topic)}`)}
          first={i === 0}
        />
      ))}
    </Card>
  );
}

/** Back to wherever Grammar was opened from; Learn when it was opened cold (a link). */
export function leaveGrammar() {
  if (router.canGoBack()) router.back();
  else router.replace('/learn' as never);
}

/**
 * Grammar home (`/practice/grammar`): the title with the number of topics, the Mixed practice card,
 * then one card per level (Beginner, Intermediate) with its topics numbered in teaching order.
 * Mixed practice is always shown, as on the board; before any topic is started the drill itself
 * says to try a topic first.
 */
export function GrammarHome() {
  const j = useJariya();
  const view = useGrammarHome();
  const count = view.status === 'ready' ? view.rows.beginner.length + view.rows.intermediate.length : 0;
  return (
    <View testID="grammar-home" style={styles.screen}>
      <LargeTitle
        title={copy.grammarHomeTitle}
        top={<RoundBack onPress={leaveGrammar} />}
      >
        <Column wide style={styles.content}>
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

  const { rows } = view;
  const playground = inMvp('playground');
  return (
    <View style={styles.wrap}>
      <FatihahCard />
      <Card testID="grammar-mixed-card" style={styles.levelCard}>
        <CardLink
          testID="grammar-mixed"
          title={copy.grammarMixedTitle}
          body={copy.grammarMixedBody}
          onPress={() => router.push('/practice/grammar-drill?mixed=1')}
          first
        />
        {playground ? (
          <CardLink
            testID="grammar-playground"
            title={copy.grammarPlaygroundTitle}
            body={copy.grammarPlaygroundBody}
            onPress={() => router.push('/practice/playground')}
            first={false}
          />
        ) : null}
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
  arabic: { fontFamily: 'AmiriQuran', fontSize: 18, lineHeight: 40, writingDirection: 'rtl', alignSelf: 'flex-start' },
  mastered: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  nextPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  nextText: { fontFamily: font.uiSemiBold, fontSize: 12 },
  linkRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  linkBody: { fontFamily: font.ui, fontSize: 14, lineHeight: 20, marginTop: 4 },
  message: { gap: 16, paddingVertical: 16 },
  messageText: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 26, textAlign: 'center' },
});
