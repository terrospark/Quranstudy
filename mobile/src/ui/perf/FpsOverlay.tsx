import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

/**
 * Dev-only performance overlay that measures frame rates and frame drops.
 * Useful for verifying 60 fps swipe smoothness on Android and iOS devices.
 */
export function FpsOverlay() {
  if (!__DEV__) {
    return null;
  }

  return <FpsMonitorView />;
}

function FpsMonitorView() {
  const [fps, setFps] = useState(60);
  const [drops, setDrops] = useState(0);

  const frameTimesRef = useRef<number[]>([]);
  const lastTimeRef = useRef<number>(performance.now());
  const rafIdRef = useRef<number | null>(null);
  const dropCountRef = useRef(0);

  useEffect(() => {
    let active = true;

    const onFrame = (now: number) => {
      if (!active) return;

      const delta = now - lastTimeRef.current;
      lastTimeRef.current = now;

      // Track frame times (rolling window of 60 frames)
      const times = frameTimesRef.current;
      times.push(delta);
      if (times.length > 60) {
        times.shift();
      }

      // Frame dropped if delta exceeded ~24ms (budget for 60fps is 16.6ms)
      if (delta > 24) {
        dropCountRef.current += 1;
      }

      // Update state once every 30 frames (~500ms) to reduce re-render overhead
      if (times.length % 30 === 0 && times.length > 0) {
        const avgDelta = times.reduce((a, b) => a + b, 0) / times.length;
        const currentFps = Math.min(60, Math.round(1000 / avgDelta));
        setFps(currentFps);
        setDrops(dropCountRef.current);
      }

      rafIdRef.current = requestAnimationFrame(onFrame);
    };

    rafIdRef.current = requestAnimationFrame(onFrame);

    return () => {
      active = false;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const badgeColor = fps >= 55 ? '#2E7D32' : fps >= 45 ? '#F57C00' : '#D32F2F';

  return (
    <View style={styles.container} pointerEvents="none" testID="fps-overlay">
      <View style={[styles.pill, { borderColor: badgeColor }]}>
        <View style={[styles.dot, { backgroundColor: badgeColor }]} />
        <Text style={styles.text}>{fps} fps</Text>
        {drops > 0 && <Text style={styles.dropText}>· {drops} drops</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 48,
    right: 12,
    zIndex: 99999,
    elevation: 99999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(11, 26, 21, 0.85)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  text: {
    color: '#ECEEEA',
    fontFamily: 'System',
    fontSize: 10,
    fontWeight: '600',
  },
  dropText: {
    color: '#D4B35A',
    fontFamily: 'System',
    fontSize: 10,
    fontWeight: '500',
    marginLeft: 4,
  },
});
