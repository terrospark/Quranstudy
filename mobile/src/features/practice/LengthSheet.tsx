import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { copy } from '../../copy';
import { sheet } from '../reader/sheetStyles';
import { useJariya } from '../../theme/theme';
import { SandButton } from '../../ui/sand/SandButton';

const LENGTHS = [10, 20] as const;

/** "Choose a practice length": two pills, carrying the mode and range on to the quiz (spec §6.5). */
export function LengthSheet() {
  const j = useJariya();
  const params = useLocalSearchParams<{ mode?: string; chapter?: string; from?: string; to?: string }>();

  const choose = (count: number) => {
    const qs = new URLSearchParams();
    qs.set('mode', params.mode ?? 'meaning');
    qs.set('count', String(count));
    if (params.chapter) qs.set('chapter', params.chapter);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    router.push(`/practice/quiz?${qs.toString()}` as never);
  };

  return (
    <View style={sheet.body}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[sheet.heading, { color: j.ink }]}>
        {copy.practiceLengthTitle}
      </Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {LENGTHS.map((n) => (
          <View key={n} style={{ flex: 1 }}>
            <SandButton label={copy.lengthOption(n)} variant="outline" onPress={() => choose(n)} />
          </View>
        ))}
      </View>
    </View>
  );
}
