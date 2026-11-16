import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { haptics } from '../../haptics';
import { usePlayRange } from '../../state/playRange';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { JuzList } from './JuzList';
import { sheet } from './sheetStyles';
import { SurahList } from './SurahList';

const TABS = [
  { value: 'surah', label: 'Surah' },
  { value: 'juz', label: 'Juz' },
] as const;
type Tab = (typeof TABS)[number]['value'];

/** Surah or juz, over the matching list; a row closes the sheet and moves the reader there. */
export function MapSheet() {
  const [tab, setTab] = useState<Tab>('surah');
  const open = usePlayRange((s) => s.chapter);
  const go = (path: string) => {
    void haptics.select();
    router.back();
    // Replace rather than push: the reader behind the sheet becomes the new surah, so Back still leaves.
    router.replace(path as never);
  };
  return (
    <ScrollView contentContainerStyle={sheet.body} stickyHeaderIndices={[0]}>
      <View>
        <SegmentedControl label="Map" hideLabel options={TABS} value={tab} onChange={setTab} />
      </View>
      {tab === 'surah' ? <SurahList onOpen={go} selected={open} /> : <JuzList onOpen={go} />}
    </ScrollView>
  );
}
