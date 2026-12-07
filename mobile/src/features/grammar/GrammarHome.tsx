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
import { quranLtr } from '../../ui/quranDirection';

/**
 * One topic: the English title and mastery line on the reading side, the Arabic term on the other.
 * The term gains its harakat as the topic is learned: bare letters before it is started, vowelled in
 * the accent while under way, gold once mastered. The next topic has a gold rim.
 */
function TopicRowView({ row, number }: { row: TopicRow; number: number }) {
  const j = useJariya();
  const arabicTerms = useStudyPrefs((s) => s.arabicTerms);
  const { topic, total, mastered, isNext, complete } = row;
  const mastery = masteryOf(row);
  const masteredLine = total > 0 ? copy.grammarMastered(mastered, total) : null;
  const label = [
    String(number),
    topic.title,
    topic.transliteration,
    masteredLine,
    isNext ? copy.grammarNext : null,
    complete ? copy.grammarCompleteBadge : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Pressable
      testID={`grammar-topic-${topic.id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push(`/practice/grammar-topic?id=${encodeURIComponent(topic.id)}`)}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <Card style={[styles.row, isNext ? { borderColor: j.gold, borderWidth: 1.5 } : null]}>
        <View style={styles.rowText}>
          <View style={styles.titleRow}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: j.goldText }]}>
              {number}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
              {topic.title}
            </Text>
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mastered, { color: isNext ? j.goldText : j.soft }]}>
            {isNext ? (masteredLine ? `${copy.grammarNext} · ${masteredLine}` : copy.grammarNext) : masteredLine ?? topic.transliteration}
          </Text>
        </View>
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
        {complete ? <EightPointStar size={16} color={j.gold} filled /> : null}
      </Card>
    </Pressable>
  );
}

function Section({ title, rows, offset }: { title: string; rows: TopicRow[]; offset: number }) {
  const j = useJariya();
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sectionTitle, { color: j.soft }]}>
        {title}
      </Text>
      {rows.map((row, i) => (
        <TopicRowView key={row.topic.id} row={row} number={offset + i + 1} />
      ))}
    </View>
  );
}

/** A low-key way into a practice mode: icon, title, one line, chevron. */
function QuietRow({ testID, icon, title, body, onPress }: { testID: string; icon: 'sparkle' | 'search'; title: string; body: string; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${body}`}
      onPress={onPress}
      style={({ pressed }) => [styles.quietRow, pressed && styles.pressed]}
    >
      <Icon name={icon} color={j.accent} size={20} />
      <View style={styles.mixedText}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mixedTitle, { color: j.ink }]}>
          {title}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mixedBody, { color: j.soft }]}>
          {body}
        </Text>
      </View>
      <Icon name="chevron" color={j.muted} size={18} />
    </Pressable>
  );
}

/** Back to wherever Grammar was opened from; Learn when it was opened cold (a link). */
export function leaveGrammar() {
  if (router.canGoBack()) router.back();
  else router.replace('/learn' as never);
}

/**
 * Grammar home (`/practice/grammar`): the title with the number of topics, mixed practice once a
 * topic has been started, then the Beginner and Intermediate topics numbered in teaching order.
 */
export function GrammarHome() {
  const j = useJariya();
  const view = useGrammarHome();
  const count = view.status === 'ready' ? view.rows.beginner.length + view.rows.intermediate.length : 0;
  return (
    <View testID="grammar-home" style={styles.screen}>
      <LargeTitle
        title={copy.grammarHomeTitle}
        top={
          <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={leaveGrammar} style={styles.back}>
            <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
          </Pressable>
        }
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
  const anyStarted = [...rows.beginner, ...rows.intermediate].some((r) => r.started);
  return (
    <View style={styles.wrap}>
      {anyStarted || inMvp('playground') ? (
        <Card style={styles.quiet}>
          {anyStarted ? (
            <QuietRow
              testID="grammar-mixed"
              icon="sparkle"
              title={copy.grammarMixedTitle}
              body={copy.grammarMixedBody}
              onPress={() => router.push('/practice/grammar-drill?mixed=1')}
            />
          ) : null}
          {anyStarted && inMvp('playground') ? <View style={[styles.divider, { backgroundColor: j.glassEdge }]} /> : null}
          {inMvp('playground') ? (
            <QuietRow
              testID="grammar-playground"
              icon="search"
              title={copy.grammarPlaygroundTitle}
              body={copy.grammarPlaygroundBody}
              onPress={() => router.push('/practice/playground')}
            />
          ) : null}
        </Card>
      ) : null}
      <Section title={copy.grammarBeginner} rows={rows.beginner} offset={0} />
      <Section title={copy.grammarIntermediate} rows={rows.intermediate} offset={rows.beginner.length} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontFamily: font.uiSemiBold, fontSize: 16 },
  content: { gap: 20, paddingTop: 4, paddingBottom: 32 },
  sub: { fontFamily: font.uiMedium, fontSize: 15, lineHeight: 22, marginHorizontal: 4 },
  number: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 22, minWidth: 20 },
  wrap: { gap: 20 },
  pressed: { opacity: 0.85 },
  section: { gap: 10 },
  sectionTitle: { fontFamily: font.uiSemiBold, fontSize: 15, marginHorizontal: 4 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12 },
  rowText: { flex: 1, gap: 2 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 28, lineHeight: 52, writingDirection: 'rtl', textAlign: 'right', ...quranLtr },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: font.uiMedium, fontSize: 16, lineHeight: 22, flex: 1 },
  mastered: { fontFamily: font.ui, fontSize: 13, lineHeight: 18, marginStart: 30 },
  quiet: { paddingVertical: 4 },
  quietRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 12, minHeight: 56 },
  divider: { height: StyleSheet.hairlineWidth, marginStart: 52 },
  mixedText: { flex: 1, gap: 2 },
  mixedTitle: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  mixedBody: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  message: { gap: 16, paddingVertical: 16 },
  messageText: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 26, textAlign: 'center' },
});
