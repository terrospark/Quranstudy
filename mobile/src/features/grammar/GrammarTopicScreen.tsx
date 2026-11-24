import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGrammarCatalog, useGrammarProgress } from '../../api/grammar';
import { useActiveLearnerId } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Shimmer } from '../../ui/Shimmer';
import { RuleCard } from './RuleCard';
import { topicRows } from './topics';

interface Props {
  topicId: string;
  onBack: () => void;
  onPractise: (topicId: string) => void;
}

/** A topic's page: its name in Arabic and English, the Rule Card, and "Practise this topic". */
export function GrammarTopicScreen({ topicId, onBack, onPractise }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId();
  const catalog = useGrammarCatalog();
  const progress = useGrammarProgress(learnerId);
  const topic = catalog.data?.topics.find((t) => t.id === topicId);
  const row =
    catalog.data && progress.data
      ? (() => {
          const rows = topicRows(catalog.data, progress.data);
          return [...rows.beginner, ...rows.intermediate].find((r) => r.topic.id === topicId);
        })()
      : undefined;

  let body;
  if (topic) {
    body = (
      <>
        <View style={styles.hero}>
          <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
            {topic.arabicTerm}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.translit, { color: j.accent }]}>
            {topic.transliteration}
          </Text>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {topic.title}
          </Text>
          {row && row.total > 0 ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mastered, { color: j.soft }]}>
              {copy.grammarMastered(row.mastered, row.total)}
            </Text>
          ) : null}
        </View>
        <RuleCard topic={topic} />
      </>
    );
  } else if (catalog.error) {
    body = (
      <View style={styles.message}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.messageText, { color: j.soft }]}>
          {copy.grammarLoadError}
        </Text>
        <ActionButton label={copy.grammarRetry} variant="filled" onPress={() => void catalog.refetch()} />
      </View>
    );
  } else if (catalog.data) {
    body = (
      <View style={styles.message}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.messageText, { color: j.soft }]}>
          {copy.grammarTopicMissing}
        </Text>
        <ActionButton label={copy.grammarEmptyAction} variant="outline" onPress={onBack} />
      </View>
    );
  } else {
    body = (
      <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar" style={styles.loading}>
        <Shimmer width={140} height={40} radius={8} />
        <Shimmer width={200} height={24} radius={8} />
        <Shimmer width="100%" height={220} radius={16} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={onBack} style={styles.back}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.backText, { color: j.accent }]}>
            ‹ {copy.readerBack}
          </Text>
        </Pressable>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.body, !topic && { paddingBottom: insets.bottom + 24 }]}>
        {body}
      </ScrollView>
      {topic ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12, borderTopColor: j.cardBorder }]}>
          <ActionButton label={copy.grammarPractise} variant="filled" tone="teal" onPress={() => onPractise(topic.id)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 20, minHeight: 52, justifyContent: 'center', alignItems: 'flex-start' },
  back: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 20 },
  hero: { alignItems: 'center', gap: 4 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 32, lineHeight: 64, writingDirection: 'rtl', textAlign: 'center' },
  translit: { fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 20, fontStyle: 'italic', textAlign: 'center' },
  title: { fontFamily: 'CrimsonPro-SemiBold', fontSize: 26, lineHeight: 32, textAlign: 'center' },
  mastered: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  message: { gap: 16, paddingTop: 32 },
  messageText: { fontFamily: 'CrimsonPro-Regular', fontSize: 20, lineHeight: 28, textAlign: 'center' },
  loading: { gap: 16, alignItems: 'center' },
});
