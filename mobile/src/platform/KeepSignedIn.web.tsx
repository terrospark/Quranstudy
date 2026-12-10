import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../copy';
import { useJariya } from '../theme/theme';
import { type as font } from '../theme/type';
import { AccessibleText as Text } from '../ui/AccessibleText';
import { sessionMode, setSessionMode } from './webPolicy';

/**
 * "Keep me signed in on this device", off by default. Off: the session lives in sessionStorage and
 * ends with the tab. On: localStorage, until Sign out. Changing it moves any saved session across
 * at once, so the choice holds for the sign-in that follows.
 */
export function KeepSignedIn() {
  const j = useJariya();
  const [on, setOn] = useState(() => sessionMode() === 'device');
  const toggle = () => {
    const next = !on;
    setSessionMode(next ? 'device' : 'tab');
    setOn(next);
  };
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={copy.webKeepSignedIn}
      accessibilityHint={copy.webKeepSignedInHint}
      onPress={toggle}
      style={styles.row}
    >
      <View style={[styles.box, { borderColor: on ? j.accent : j.outline, backgroundColor: on ? j.accent : 'transparent' }]}>
        {on && <Text style={[styles.tick, { color: j.bg }]}>✓</Text>}
      </View>
      <View style={styles.text}>
        <Text style={[styles.label, { color: j.ink }]}>{copy.webKeepSignedIn}</Text>
        <Text style={[styles.hint, { color: j.muted }]}>{copy.webKeepSignedInHint}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 44, paddingVertical: 6 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  tick: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 16 },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 20 },
  hint: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
});
