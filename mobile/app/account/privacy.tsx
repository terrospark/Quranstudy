import { router } from '../../src/navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { copy } from '../../src/copy';
import { PRIVACY_MD } from '../../src/features/account/content';
import { Markdown } from '../../src/features/account/Markdown';
import { useJariya } from '../../src/theme/theme';
import { LargeTitle } from '../../src/ui/LargeTitle';

export default function Privacy() {
  const j = useJariya();
  return (
    <LargeTitle
      title={copy.privacyTitle}
      right={
        <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))} style={styles.done}>
          <Text style={[styles.doneText, { color: j.accent }]}>{copy.done}</Text>
        </Pressable>
      }
    >
      <View style={styles.pad}>
        <Markdown source={PRIVACY_MD} />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingBottom: 40 },
  done: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  doneText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
