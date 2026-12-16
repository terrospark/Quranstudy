import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { LearnStages } from '../../features/lessons/LearnPathList';
import { litText } from '../../features/lessons/learnText';
import { useLearnPath } from '../../features/lessons/useLearnPath';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { LargeTitle } from '../../ui/LargeTitle';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/learn'));

/** The whole course off iOS: every stage and lesson, the next one leading its stage. */
export function LearnPathNative() {
  const j = useJariya();
  const view = useLearnPath();
  return (
    <LargeTitle
      title={litText.wholePath}
      top={
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={leave} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>{`‹ ${copy.readerBack}`}</Text>
        </Pressable>
      }
    >
      <View style={styles.stack}>
        <LearnStages view={view} />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8, paddingBottom: 32 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontFamily: font.uiSemiBold, fontSize: 16 },
});
