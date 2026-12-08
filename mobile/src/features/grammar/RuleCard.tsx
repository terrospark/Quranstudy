import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { GrammarTopic } from '../../api/grammar';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y, useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { MixedText } from './MixedText';
import { quranLtr } from '../../ui/quranDirection';

/** A topic's rule and its two examples. Every line wraps; the card grows with its text. */
export function RuleCard({ topic }: { topic: GrammarTopic }) {
  const j = useJariya();
  return (
    <Card style={styles.card}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.label, { color: j.accent }]}
      >
        {copy.grammarRuleTitle}
      </Text>
      <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rule, { color: j.ink }]}>
        {topic.rule}
      </MixedText>
      <View style={[styles.divider, { backgroundColor: j.cardBorder }]} />
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.label, { color: j.accent }]}
      >
        {copy.grammarExamples}
      </Text>
      {topic.examples.map((ex, i) => (
        <View key={i} style={styles.example}>
          <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
            {ex.arabic}
          </Text>
          <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.english, { color: j.soft }]}>
            {ex.english}
          </MixedText>
        </View>
      ))}
    </Card>
  );
}

/**
 * The Rule Card as a hint: a bottom sheet over a dimmed page. Its content scrolls, so a long
 * rule at a large text size never runs off the screen.
 */
export function RuleSheet({ topic, visible, onClose }: { topic: GrammarTopic; visible: boolean; onClose: () => void }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  return (
    <Modal
      transparent
      visible={visible}
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        {/* Dims the page with its own darkest colour (ink by day, the page by night): no new colour. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readerClose}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: j.dark ? j.bg : j.ink, opacity: j.dark ? 0.7 : 0.4 }]}
        />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: j.sheet, paddingBottom: insets.bottom + 16, marginTop: insets.top + 24 }]}
        >
          <View style={[styles.grabber, { backgroundColor: j.outline }]} />
          <View style={styles.sheetHeader}>
            <View style={styles.closeSpacer} />
            <View style={styles.sheetTitles}>
              <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sheetArabic, { color: j.ink }]}>
                {topic.arabicTerm}
              </Text>
              <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sheetTitle, { color: j.ink }]}>
                {topic.title}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.readerClose}
              onPress={onClose}
              style={[styles.close, { borderColor: j.outline }]}
            >
              <Icon name="close" color={j.ink} size={18} />
            </Pressable>
          </View>
          <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator>
            <RuleCard topic={topic} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 12 },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  rule: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 27 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
  example: { gap: 2 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 52, writingDirection: 'rtl', textAlign: 'right', ...quranLtr },
  english: { fontFamily: 'CrimsonPro-Regular', fontSize: 16, lineHeight: 23 },
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8, paddingHorizontal: 20 },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: 8 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingBottom: 12 },
  sheetTitles: { flex: 1, gap: 2 },
  closeSpacer: { width: 44 },
  sheetArabic: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: 48, writingDirection: 'rtl', textAlign: 'center' },
  sheetTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 28, textAlign: 'center' },
  close: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  // Shrinks inside the sheet's max height so a long rule scrolls instead of running off screen.
  sheetScroll: { flexShrink: 1 },
  sheetBody: { paddingBottom: 8 },
});
