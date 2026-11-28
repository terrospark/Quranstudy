import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGrammarHome } from './useGrammarScreens';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';
import { EightPointStar } from './EightPointStar';
import type { TopicRow } from './topics';
import { inMvp } from '../mvp';
import { useStudyPrefs } from '../settings/studyPrefs';

/** One topic: Arabic term over the English title, a slim progress bar, and its Next pill or star. */
function TopicRowView({ row, number }: { row: TopicRow; number: number }) {
  const j = useJariya();
  const arabicTerms = useStudyPrefs((s) => s.arabicTerms);
  const { topic, total, mastered, isNext, complete } = row;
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
      <Card style={[styles.row, isNext ? { borderColor: j.gold, borderWidth: 1 } : null]}>
        {arabicTerms ? (
          <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
            {topic.arabicTerm}
          </Text>
        ) : null}
        <View style={styles.titleRow}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: j.goldText }]}>
            {number}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {topic.title}
          </Text>
          {isNext ? (
            <View style={[styles.pill, { backgroundColor: j.goldFaint, borderColor: j.gold }]}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillText, { color: j.goldText }]}>
                {copy.grammarNext}
              </Text>
            </View>
          ) : null}
          {complete ? <EightPointStar size={22} color={j.gold} filled /> : null}
        </View>
        {masteredLine ? (
          <>
            <View style={[styles.track, { backgroundColor: j.ringTrack }]}>
              <View style={[styles.fill, { backgroundColor: j.accent, width: `${Math.min(1, mastered / total) * 100}%` }]} />
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mastered, { color: j.soft }]}>
              {masteredLine}
            </Text>
          </>
        ) : null}
      </Card>
    </Pressable>
  );
}

function Section({ title, rows, offset }: { title: string; rows: TopicRow[]; offset: number }) {
  const j = useJariya();
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sectionTitle, { color: j.accent }]}>
        {title}
      </Text>
      {rows.map((row, i) => (
        <TopicRowView key={row.topic.id} row={row} number={offset + i + 1} />
      ))}
    </View>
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
  const insets = useSafeAreaInsets();
  const view = useGrammarHome();
  const count = view.status === 'ready' ? view.rows.beginner.length + view.rows.intermediate.length : 0;
  return (
    <View testID="grammar-home" style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={leaveGrammar} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.heading}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.screenTitle, { color: j.ink }]}>
            {copy.grammarHomeTitle}
          </Text>
          {count > 0 ? <Text style={[styles.sub, { color: j.soft }]}>{copy.grammarHomeSub(count)}</Text> : null}
        </View>
        <GrammarTopics view={view} />
      </ScrollView>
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
      {anyStarted ? (
        <Pressable
          testID="grammar-mixed"
          accessibilityRole="button"
          accessibilityLabel={`${copy.grammarMixedTitle}, ${copy.grammarMixedBody}`}
          onPress={() => router.push('/practice/grammar-drill?mixed=1')}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.mixed}>
            <View style={[styles.mixedIcon, { backgroundColor: j.goldFaint }]}>
              <Icon name="sparkle" color={j.accent} size={20} />
            </View>
            <View style={styles.mixedText}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mixedTitle, { color: j.ink }]}>
                {copy.grammarMixedTitle}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mixedBody, { color: j.soft }]}>
                {copy.grammarMixedBody}
              </Text>
            </View>
            <Icon name="chevron" color={j.muted} size={18} />
          </Card>
        </Pressable>
      ) : null}
      {inMvp('playground') ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/practice/playground')} style={({ pressed }) => [pressed && styles.pressed]}>
          <Card style={styles.mixed}>
            <View style={[styles.mixedIcon, { backgroundColor: j.goldFaint }]}>
              <Icon name="search" color={j.goldText} size={20} />
            </View>
            <View style={styles.mixedText}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mixedTitle, { color: j.ink }]}>
                Ayah Grammar Playground
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mixedBody, { color: j.soft }]}>
                Pick any Surah &amp; Ayah for a free-play Nahw quiz
              </Text>
            </View>
            <Icon name="chevron" color={j.muted} size={18} />
          </Card>
        </Pressable>
      ) : null}
      <Section title={copy.grammarBeginner} rows={rows.beginner} offset={0} />
      <Section title={copy.grammarIntermediate} rows={rows.intermediate} offset={rows.beginner.length} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  back: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  content: { gap: 20, paddingTop: 4, paddingHorizontal: 20 },
  heading: { gap: 4 },
  screenTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 30, lineHeight: 38 },
  sub: { fontFamily: 'Inter-Medium', fontSize: 15, lineHeight: 22 },
  number: { fontFamily: 'Inter-SemiBold', fontSize: 14, lineHeight: 22, minWidth: 20 },
  wrap: { gap: 20 },
  pressed: { opacity: 0.85 },
  section: { gap: 10 },
  sectionTitle: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  row: { minHeight: 56, paddingHorizontal: 18, paddingVertical: 12, gap: 6 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 44, writingDirection: 'rtl', textAlign: 'right' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: 'Inter-Medium', fontSize: 16, lineHeight: 22, flex: 1 },
  pill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 3, flexShrink: 0 },
  pillText: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 4 },
  fill: { height: 4, borderRadius: 2 },
  mastered: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  mixed: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, minHeight: 56 },
  mixedIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  mixedText: { flex: 1, gap: 2 },
  mixedTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, lineHeight: 26 },
  mixedBody: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  message: { gap: 16, paddingVertical: 16 },
  messageText: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 26, textAlign: 'center' },
});
