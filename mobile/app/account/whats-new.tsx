import { router } from '../../src/navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { copy } from '../../src/copy';
import { WHATS_NEW } from '../../src/features/account/whatsNew';
import { useJariya } from '../../src/theme/theme';
import { type as font } from '../../src/theme/type';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { Card } from '../../src/ui/primitives/Card';
import { Column } from '../../src/ui/primitives/Column';
import { MAX_FONT_SCALE } from '../../src/theme/type';

export default function WhatsNew() {
  const j = useJariya();
  return (
    <LargeTitle
      title={copy.whatsNewTitle}
      right={
        <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))} style={styles.done}>
          <Text style={[styles.doneText, { color: j.accent }]}>{copy.done}</Text>
        </Pressable>
      }
    >
      <Column wide style={styles.stack}>
        {WHATS_NEW.map((section) => (
          <Card key={section.title} style={styles.card}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
              {section.title}
            </Text>
            <View style={styles.items}>
              {section.items.map((item) => (
                <View key={item} style={styles.item}>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.bullet, { color: j.goldText }]}>
                    •
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.text, { color: j.ink }]}>
                    {item}
                  </Text>
                </View>
              ))}
            </View>
          </Card>
        ))}
      </Column>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingBottom: 40 },
  card: { padding: 20, gap: 12 },
  title: { fontFamily: font.display, fontSize: 22 },
  items: { gap: 8 },
  item: { flexDirection: 'row', gap: 10 },
  bullet: { fontFamily: font.ui, fontSize: 17, lineHeight: 24 },
  text: { flex: 1, fontFamily: font.ui, fontSize: 17, lineHeight: 24 },
  done: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  doneText: { fontFamily: font.uiSemiBold, fontSize: 16 },
});
