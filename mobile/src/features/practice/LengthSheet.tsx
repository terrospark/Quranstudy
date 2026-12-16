import { useLocalSearchParams } from 'expo-router';
import { router } from '../../navigation/router';
import { View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { sheet } from '../reader/sheetStyles';
import { LENGTHS, quizPath } from './lengthRoute';
import { useJariya } from '../../theme/theme';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { MAX_FONT_SCALE } from '../../theme/type';

/** "Choose a practice length": two pills, carrying the mode and range on to the quiz (spec §6.5). */
export function LengthSheet() {
  const j = useJariya();
  const params = useLocalSearchParams<{ mode?: string; chapter?: string; from?: string; to?: string }>();

  const choose = (count: number) => router.push(quizPath(params, count) as never);

  return (
    <View style={sheet.body}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.heading, { color: j.ink }]}>
        {copy.practiceLengthTitle}
      </Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {LENGTHS.map((n) => (
          <View key={n} style={{ flex: 1 }}>
            <ActionButton label={copy.lengthOption(n)} variant="tinted" onPress={() => choose(n)} />
          </View>
        ))}
      </View>
    </View>
  );
}
