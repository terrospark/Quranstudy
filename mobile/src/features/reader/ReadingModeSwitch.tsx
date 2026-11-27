import { StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { Segmented } from '../../ui/Segmented';
import { useReaderSettings, type ReaderLayout } from './readerSettings';

/** Room the switch takes under the reader's header: a 44 pt cell inside its track, and nothing more. */
export const MODE_SWITCH_HEIGHT = 52;

/** The three ways to read, in the order they are shown. */
export const readingModes = (): { value: ReaderLayout; label: string }[] => [
  { value: 'wordByWord', label: copy.readerModeStudy },
  { value: 'mushaf', label: copy.readerLayoutMushaf },
  { value: 'freeroam', label: copy.readerModeFreeroam },
];

/** Study, Mushaf or Free roam: one touch changes how the same place in the Quran is read. */
export function ReadingModeSwitch() {
  const layout = useReaderSettings((s) => s.layout);
  const setLayout = useReaderSettings((s) => s.setLayout);
  return (
    <View testID="reading-mode-switch" style={styles.wrap}>
      <Segmented label={copy.readingMode} hideLabel options={readingModes()} value={layout} onChange={setLayout} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: MODE_SWITCH_HEIGHT, paddingHorizontal: 12, justifyContent: 'center' },
});
