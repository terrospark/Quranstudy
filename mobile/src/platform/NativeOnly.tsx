import { router } from '../navigation/router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../copy';
import { useJariya } from '../theme/theme';
import { type as font } from '../theme/type';
import { AccessibleText as Text } from '../ui/AccessibleText';
import { notOnThisPlatform, type NativeFeature } from './webPolicy';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/** The card a route shows in place of a feature this platform does not offer (only the browser build). */
export function NotOnThisDevice() {
  const j = useJariya();
  return (
    <View style={[styles.root, { backgroundColor: j.bg }]}>
      <View style={[styles.card, { backgroundColor: j.surface, borderColor: j.outline }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
          {copy.webAppOnlyTitle}
        </Text>
        <Text style={[styles.body, { color: j.soft }]}>{copy.webAppOnlyBody}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.webAppOnlyBack}
          onPress={leave}
          style={[styles.button, { backgroundColor: j.buttonFill }]}
        >
          <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.webAppOnlyBack}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Renders `children` where `feature` is offered, else the "this is in the Jariya app" card.
 * On a phone every feature is offered, so this is just `children`.
 */
export function NativeOnly({ feature, children }: { feature: NativeFeature; children: ReactNode }) {
  if (notOnThisPlatform(feature)) return <NotOnThisDevice />;
  return <>{children}</>;
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 440, borderRadius: 24, borderWidth: 1, padding: 24, gap: 14 },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 30 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, alignSelf: 'flex-start' },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16 },
});
