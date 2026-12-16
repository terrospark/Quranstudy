import { StyleSheet, View } from 'react-native';

import { useJariya } from '../../../theme/theme';

/** A thin bar for a download under way; `fraction` 0–1. */
export function DownloadBar({ fraction, label, testID }: { fraction: number; label: string; testID?: string }) {
  const j = useJariya();
  const now = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now }}
      style={[styles.track, { backgroundColor: j.ringTrack }]}
    >
      <View style={[styles.fill, { width: `${Math.max(now, 2)}%`, backgroundColor: j.accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
