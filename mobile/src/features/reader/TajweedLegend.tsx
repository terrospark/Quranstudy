import { ScrollView, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { readingStyleColors } from '../../theme/readingStyles';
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
      {TAJWEED_RULES.map(({ rule, name, description, example }) => {
        const colour = tajweedColour(rule, readerStyle, page.background);
        return (
          <View key={rule} testID={`tajweed-rule-${rule}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
            <View accessibilityElementsHidden style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: colour }} />
            <Text accessibilityElementsHidden accessibilityLanguage="ar" style={{ color: colour, fontFamily: 'AmiriQuran', fontSize: 25, lineHeight: 42, minWidth: 34, textAlign: 'center' }}>
              {example}
            </Text>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: page.heading, fontFamily: 'Inter-Medium', fontSize: 15 }}>{name}</Text>
              <Text style={{ color: page.text, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19 }}>{description}</Text>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}
