import { memo, useState } from 'react';
import { I18nManager, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useJariya } from '../../theme/theme';
import { MAP_COLUMNS, nearestSurah, stepSurah } from './rootAyat';

const GAP = 4;
const ROWS = 6;

interface Props {
  /** Words of the root per surah; index 0 is surah 1. */
  perSurah: number[];
  /** The surah drawn in gold. */
  selected: number | null;
  /** Spoken name of the map. */
  label: string;
  /** Spoken value: the selected surah and its count. */
  value: string;
  hint: string;
  /** A touch on the map: the surah with the root nearest to the finger. */
  onTouch: (chapter: number) => void;
  /** A screen-reader step to the next or previous surah with the root. */
  onStep: (chapter: number) => void;
}

/**
 * The 114 surahs as a 19-column map: gold for the chosen surah, accent where the root appears.
 * The cells are far smaller than a finger, so the whole map is one control: a touch picks the
 * nearest surah that has the root, and a screen reader steps through those surahs.
 */
export const RootSurahMap = memo(function RootSurahMap({ perSurah, selected, label, value, hint, onTouch, onStep }: Props) {
  const j = useJariya();
  const [width, setWidth] = useState(0);

  const touch = ({ nativeEvent }: GestureResponderEvent) => {
    if (width <= 0) return;
    const pitch = (width + GAP) / MAP_COLUMNS;
    const clamp = (n: number, max: number) => Math.min(max, Math.max(0, Math.floor(n)));
    const across = clamp(nativeEvent.locationX / pitch, MAP_COLUMNS - 1);
    const column = I18nManager.isRTL ? MAP_COLUMNS - 1 - across : across;
    const chapter = nearestSurah(perSurah, clamp(nativeEvent.locationY / pitch, ROWS - 1), column);
    if (chapter !== null) onTouch(chapter);
  };

  return (
    <Pressable
      testID="root-map"
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityHint={hint}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (selected === null) return;
        if (nativeEvent.actionName === 'increment') onStep(stepSurah(perSurah, selected, 1));
        if (nativeEvent.actionName === 'decrement') onStep(stepSurah(perSurah, selected, -1));
      }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onPress={touch}
      style={styles.map}
    >
      <View pointerEvents="none" style={styles.rows}>
        {Array.from({ length: ROWS }, (_, row) => (
          <View key={row} style={styles.row}>
            {Array.from({ length: MAP_COLUMNS }, (_, column) => {
              const chapter = row * MAP_COLUMNS + column + 1;
              const count = perSurah[chapter - 1] ?? 0;
              return (
                <View
                  key={chapter}
                  testID={`root-map-cell-${chapter}`}
                  style={[
                    styles.cell,
                    { backgroundColor: chapter === selected ? j.gold : count > 0 ? j.accent : j.track },
                    // Colour alone must not carry the choice: the chosen surah also has a ring.
                    chapter === selected && { borderWidth: 1.5, borderColor: j.ink },
                  ]}
                />
              );
            })}
          </View>
        ))}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  map: { minHeight: 44, justifyContent: 'center' },
  rows: { gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  cell: { flex: 1, aspectRatio: 1, borderRadius: 4 },
});
