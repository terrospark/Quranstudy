import { StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { space } from '../../theme/scale';
import { Segmented } from '../../ui/Segmented';
import type { AdhkarSlot } from './types';

/** What the morning-and-evening chapter is read as: one half of the day, or the whole chapter. */
export type ChapterHalf = 'morning' | 'evening' | 'all';

/** The half a chapter's slot stands for (no slot: the whole chapter). */
export function halfOf(slot: AdhkarSlot | null): ChapterHalf {
  return slot === 'morning' || slot === 'evening' ? slot : 'all';
}

/**
 * Morning | Evening | All, under the header of chapter 27, which holds both halves of the day.
 * Morning and Evening are the very pages (and the same count of the day) the Today card opens;
 * All is the whole chapter, as the book's own list has it.
 */
export function SlotChooser({ value, onChange }: { value: ChapterHalf; onChange(next: ChapterHalf): void }) {
  return (
    <View testID="adhkar-slot-chooser" style={styles.row}>
      <Segmented<ChapterHalf>
        label={copy.adhkar.slotChooser}
        hideLabel
        value={value}
        onChange={onChange}
        options={[
          { value: 'morning', label: copy.adhkar.slotMorning },
          { value: 'evening', label: copy.adhkar.slotEvening },
          { value: 'all', label: copy.adhkar.slotAll },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({ row: { paddingHorizontal: space.lg, paddingBottom: space.sm } });
