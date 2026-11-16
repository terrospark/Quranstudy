import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Card } from '../../ui/primitives/Card';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { shareJariya } from './share';
import { MAX_FONT_SCALE } from '../../theme/type';

/** The reference's Donate banner, as Share Jariya: there are no payments. */
export function ShareBanner() {
  const j = useJariya();
  const wash = j.washes.banner[0] ?? j.card;
  return (
    <Card testID="share-banner" style={[styles.card, { backgroundColor: wash }]}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.shareBannerTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
        {copy.shareBannerBody}
      </Text>
      <View style={styles.button}>
        <ActionButton variant="filled" label={copy.shareButton} icon="share" onPress={() => void shareJariya()} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 8 },
  title: { fontFamily: font.display, fontSize: 22 },
  body: { fontFamily: font.ui, fontSize: 15, lineHeight: 21 },
  button: { marginTop: 8, alignSelf: 'flex-start' },
});
