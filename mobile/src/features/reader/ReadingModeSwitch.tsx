import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { create } from 'zustand';
import { copy } from '../../copy';
import { Segmented } from '../../ui/Segmented';
import { useReaderSettings, type ReaderLayout } from './readerSettings';

/** Least room the switch takes under the reader's header: a 44 pt cell inside its track. */
export const MODE_SWITCH_HEIGHT = 52;

/** An ayah a reader is at. */
export interface ReadingPlace {
  chapter: number;
  verse: number;
}

interface ReadingModeState {
  /** Room the switch really takes: more than the least when large text or a long label wraps. */
  height: number;
  /** The ayah that was on screen when the mode was last changed; the new mode opens there. */
  carried: ReadingPlace | null;
}

/** Not saved: it lives for one visit to the reader. */
export const useReadingMode = create<ReadingModeState>(() => ({ height: MODE_SWITCH_HEIGHT, carried: null }));

/** The room to leave under the header for the switch. */
export const useModeSwitchHeight = () => useReadingMode((s) => s.height);

let placeSource: (() => ReadingPlace | null) | null = null;

/** The mode on screen says how to find the ayah in view; null when it leaves. */
export function setReadingPlaceSource(source: (() => ReadingPlace | null) | null) {
  placeSource = source;
}

/** Change how the Quran is read, remembering the ayah in view so the new mode opens on it. */
export function changeReadingMode(next: ReaderLayout) {
  useReadingMode.setState({ carried: placeSource?.() ?? null });
  useReaderSettings.getState().setLayout(next);
}

export function clearCarriedPlace() {
  useReadingMode.setState({ carried: null });
}

/**
 * Where a mode opens: the ayah carried from the mode before when it is in this surah, else what
 * the route asked for. A carried ayah leaves the page to be worked out from it.
 */
export function startingPlace(
  carried: ReadingPlace | null,
  chapter: number,
  initialVerse: number | undefined,
  initialPage: number | undefined,
): { verse: number | undefined; page: number | undefined } {
  if (carried && carried.chapter === chapter) return { verse: carried.verse, page: undefined };
  return { verse: initialVerse, page: initialPage };
}

/** The three ways to read, in the order they are shown. */
export const readingModes = (): { value: ReaderLayout; label: string }[] => [
  { value: 'wordByWord', label: copy.readerModeStudy },
  { value: 'mushaf', label: copy.readerLayoutMushaf },
  { value: 'freeroam', label: copy.readerModeFreeroam },
];

const measured = (event: LayoutChangeEvent) => {
  const height = Math.max(MODE_SWITCH_HEIGHT, Math.ceil(event.nativeEvent.layout.height));
  if (height !== useReadingMode.getState().height) useReadingMode.setState({ height });
};

/** Study, Mushaf or Free roam: one touch changes how the same place in the Quran is read. */
export function ReadingModeSwitch() {
  const layout = useReaderSettings((s) => s.layout);
  return (
    <View testID="reading-mode-switch" onLayout={measured} style={styles.wrap}>
      <Segmented label={copy.readingMode} hideLabel options={readingModes()} value={layout} onChange={changeReadingMode} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: MODE_SWITCH_HEIGHT, paddingHorizontal: 12, justifyContent: 'center' },
});
