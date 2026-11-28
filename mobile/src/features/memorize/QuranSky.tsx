import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import type { Chapter, HifzSummary } from '../../api/types';
import { copy } from '../../copy';
import type { Jariya } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { starAt, starBrightness, starLayout, starStateFor, type StarState } from './sky';

/**
 * Lowest drawn opacity per state. Stars are tappable, so each must keep 3:1 against bg
 * in every palette; the accent floor is set by Noor light, the ink floor by Night & Gold light.
 */
export const STAR_FLOOR: Record<StarState, number> = { none: 0.55, learning: 0.85, memorized: 0.55 };
/** The accessible area around each star, centred on it. */
const A11Y_BOX = 24;

const RADIUS: Record<StarState, number> = { none: 1.6, learning: 3.6, memorized: 4.4 };

/** Ink for none and memorized (told apart by size and brightness), accent for learning. */
export const starColour = (j: Jariya, state: StarState) => (state === 'learning' ? j.accent : j.ink);

/** `starBrightness`, raised to the state's contrast floor. */
export const starOpacity = (state: StarState, brightness: number) => Math.max(brightness, STAR_FLOOR[state]);

interface Props {
  /** Undefined while loading or after an error: every star is drawn dim. */
  summary?: HifzSummary;
  chapters?: Chapter[];
  /** Gets the surah number (1-114). */
  onSelect: (chapter: number) => void;
}

/** 114 stars on concentric rings, one per surah, lit by how much of it is memorized. The sky is still. */
export function QuranSky({ summary, chapters, onSelect }: Props) {
  const j = useJariya();
  const [size, setSize] = useState(0);
  const stars = useMemo(() => starLayout(), []);

  const info = useMemo(() => {
    const byId = new Map((chapters ?? []).map((c) => [c.id, c]));
    return stars.map((s) => {
      const chapter = byId.get(s.chapter);
      const total = chapter?.versesCount ?? 0;
      const progress = summary?.chapters[s.chapter];
      const memorized = progress?.memorized ?? 0;
      const state = starStateFor(progress, total);
      const name = chapter?.nameSimple ?? copy.surahNumber(s.chapter);
      return {
        state,
        brightness: starBrightness(memorized, total),
        label: total > 0 ? copy.skyStar(name, memorized, total) : name,
      };
    });
  }, [stars, chapters, summary]);

  const centre = size / 2;

  return (
    <Pressable
      testID="quran-sky"
      accessible={false}
      onLayout={(e) => setSize(e.nativeEvent.layout.width)}
      onPress={(e) => {
        const n = starAt(e.nativeEvent.locationX, e.nativeEvent.locationY, size, stars);
        if (n !== null) onSelect(n);
      }}
      style={styles.sky}
    >
      {size > 0 && (
        <>
          <View pointerEvents="none">
            <Svg width={size} height={size}>
              {[0.46, 0.28].map((f) => (
                <Circle
                  key={f}
                  cx={centre}
                  cy={centre}
                  r={f * size}
                  fill="none"
                  stroke={j.outline}
                  strokeOpacity={0.8}
                  strokeWidth={1}
                />
              ))}
              <G>
                {stars.map((s, i) => (
                  <Circle
                    key={s.chapter}
                    testID={`star-${s.chapter}`}
                    cx={s.x * size}
                    cy={s.y * size}
                    r={RADIUS[info[i].state]}
                    fill={starColour(j, info[i].state)}
                    fillOpacity={starOpacity(info[i].state, info[i].brightness)}
                  />
                ))}
              </G>
            </Svg>
          </View>
          {/* Screen readers get one button per star; touches fall through to the sky's nearest-star hit test. */}
          {stars.map((s, i) => (
            <View
              key={s.chapter}
              accessible
              accessibilityRole="button"
              accessibilityLabel={info[i].label}
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && onSelect(s.chapter)}
              pointerEvents="box-none"
              style={[
                styles.a11yBox,
                { left: s.x * size - A11Y_BOX / 2, top: s.y * size - A11Y_BOX / 2 },
              ]}
            />
          ))}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sky: { width: '100%', aspectRatio: 1 },
  a11yBox: { position: 'absolute', width: A11Y_BOX, height: A11Y_BOX },
});
