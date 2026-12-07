import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGrammarTopic } from './useGrammarScreens';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Shimmer } from '../../ui/Shimmer';
import { RuleCard } from './RuleCard';
import { RoundBack } from './GrammarHome';

interface Props {
  topicId: string;
  onBack: () => void;
  onPractise: (topicId: string) => void;
}

/**
 * A topic's page, as on the Grammar board: a round back button beside the English title and its
 * transliteration, the Arabic term large and centred, the Rule Card, then "Practise this topic".
 */
export function GrammarTopicScreen({ topicId, onBack, onPractise }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const view = useGrammarTopic(topicId);
  const topic = view.status === 'ready' ? view.topic : undefined;

  let body;
  if (view.status === 'ready') {
    const { row } = view;
    body = (
      <>
        <View style={styles.hero}>
          <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.accent }]}>
            {view.topic.arabicTerm}
          </Text>
          {row && row.total > 0 ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mastered, { color: j.soft }]}>
              {copy.grammarMastered(row.mastered, row.total)}
            </Text>
          ) : null}
        </View>
        <RuleCard topic={view.topic} />
      </>
    );
  } else if (view.status === 'error') {
    body = (
      <View style={styles.message}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.messageText, { color: j.soft }]}>
          {copy.grammarLoadError}
        </Text>
        <ActionButton label={copy.grammarRetry} variant="filled" onPress={view.retry} />
      </View>
    );
  } else if (view.status === 'missing') {
    body = (
      <View style={styles.message}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.messageText, { color: j.soft }]}>
          {copy.grammarTopicMissing}
        </Text>
        <ActionButton label={copy.grammarEmptyAction} variant="tinted" onPress={onBack} />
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
        <RoundBack onPress={onBack} />
        {topic ? (
          <View style={styles.heading}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
              {topic.title}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.translit, { color: j.soft }]}>
              {topic.transliteration}
            </Text>
          </View>
        ) : null}
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.body, !topic && { paddingBottom: insets.bottom + 24 }]}>
        {body}
      </ScrollView>
      {topic ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12, borderTopColor: j.cardBorder }]}>
          <ActionButton label={copy.grammarPractise} variant="filled" onPress={() => onPractise(topic.id)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 20, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { flex: 1, minWidth: 0 },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 20 },
  hero: { alignItems: 'center', gap: 4 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 30, lineHeight: 68, writingDirection: 'rtl', textAlign: 'center' },
  translit: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 27 },
  mastered: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  message: { gap: 16, paddingTop: 32 },
  messageText: { fontFamily: 'CrimsonPro-Regular', fontSize: 20, lineHeight: 28, textAlign: 'center' },
  loading: { gap: 16, alignItems: 'center' },
});
