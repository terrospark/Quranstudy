import { ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { readingStyleColors } from '../../theme/readingStyles';
import { withAlpha } from '../../theme/contrast';
import { sheet } from './sheetStyles';
import { useReaderSettings } from './readerSettings';
import { TAJWEED_RULES, tajweedColour } from './tajweed';

/** A colour key for the rules marked in Uthmani and Naskh reader text. */
export function TajweedLegend() {
  const j = useJariya();
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  const page = readingStyleColors(readerStyle, j);
  return (
    <ScrollView contentContainerStyle={[sheet.body, { backgroundColor: page.background }]} testID="tajweed-legend">
      <Text accessibilityRole="header" style={[sheet.heading, { color: page.heading }]}>{copy.tajweedLegendTitle}</Text>
      <View style={styles.list}>
        {TAJWEED_RULES.map(({ rule, name, description, example }) => {
          const colour = tajweedColour(rule, readerStyle, page.background);
          return (
            <View
              key={rule}
              testID={`tajweed-rule-${rule}`}
              style={[
                styles.ruleCard,
                {
                  borderColor: withAlpha(colour, 0.28),
                  backgroundColor: withAlpha(colour, 0.06),
                },
              ]}
            >
              <View
                accessibilityElementsHidden
                style={[
                  styles.specimenBadge,
                  {
                    backgroundColor: withAlpha(colour, 0.14),
                    borderColor: withAlpha(colour, 0.35),
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: colour }]} />
                <Text
                  accessibilityElementsHidden
                  accessibilityLanguage="ar"
                  style={[styles.specimenText, { color: colour }]}
                >
                  {example}
                </Text>
              </View>
              <View style={styles.ruleBody}>
                <Text style={[styles.ruleName, { color: page.heading }]}>{name}</Text>
                <Text style={[styles.ruleDesc, { color: page.text }]}>{description}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  ruleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  specimenBadge: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  specimenText: {
    fontFamily: 'AmiriQuran',
    fontSize: 26,
    lineHeight: 42,
    textAlign: 'center',
  },
  ruleBody: {
    flex: 1,
    gap: 3,
  },
  ruleName: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
  },
  ruleDesc: {
    fontFamily: 'Inter-Regular',
    fontSize: 13,
    lineHeight: 19,
  },
});
