import { useState } from 'react';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useReciters } from '../../api/queries';
import { useReaderSettings } from '../reader/readerSettings';
import { settingsText } from './settingsText';

/** The parts of Settings the filter at the top can narrow the screen to. */
export type SettingsSection = 'all' | 'look' | 'family' | 'reading' | 'listening' | 'reminders' | 'about';

/** Filter choices in screen order, read at call time so they follow the app language. */
export function settingsSections(): readonly { value: SettingsSection; label: string }[] {
  return [
    { value: 'all', label: copy.settingsFilterAll },
    { value: 'look', label: copy.settingsFilterLook },
    { value: 'reading', label: copy.settingsReading },
    { value: 'listening', label: copy.settingsListening },
    { value: 'reminders', label: settingsText.chipReminders },
    { value: 'family', label: settingsText.chipFamily },
    { value: 'about', label: settingsText.chipAbout },
  ];
}

/** The chosen filter and a test for whether a section is on screen. Shared by both Settings screens. */
export function useSettingsFilter() {
  const [filter, setFilter] = useState<SettingsSection>('all');
  const choose = (next: SettingsSection) => {
    void haptics.select();
    setFilter(next);
  };
  const shows = (section: Exclude<SettingsSection, 'all'>) => filter === 'all' || filter === section;
  return { filter, choose, shows };
}

/** The chosen reciter's name; undefined while the list is loading. */
export function useReciterName(): string | undefined {
  const id = useReaderSettings((s) => s.reciterId);
  const kind = useReaderSettings((s) => s.reciterKind);
  const source = useReaderSettings((s) => s.reciterSource);
  return useReciters().data?.find((r) => r.id === id && r.kind === kind && r.source === source)?.name;
}
