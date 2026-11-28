import { ActionSheetIOS, Alert, Platform } from 'react-native';
import { copy } from '../../copy';

export interface MenuItem {
  title: string;
  run: () => void;
}

/** What the reader's three-dot button offers. */
export function readerMenuItems(opts: {
  /** Study and Mushaf only: Free roam shows one ayah's Translation in its card instead. */
  translation?: { shown: boolean; set: (show: boolean) => void };
  push: (path: string) => void;
  onVoice?: () => void;
  /** Word meanings, offered here when the header has no room for its own toggle. */
  meanings?: { shown: boolean; set: (v: boolean) => void };
  /** From useStartPortionHere: starts the Daily Portion at the open surah. */
  portion?: { label: string; done: boolean; start: () => void } | null;
}): MenuItem[] {
  return [
    ...(opts.onVoice ? [{ title: 'Voice commands', run: opts.onVoice }] : []),
    { title: copy.readerPlayback, run: () => opts.push('/reader/playback') },
    { title: copy.readerSettings, run: () => opts.push('/reader/settings') },
    ...(opts.translation
      ? [{ title: opts.translation.shown ? copy.hideTranslation : copy.showTranslation, run: () => opts.translation!.set(!opts.translation!.shown) }]
      : []),
    ...(opts.meanings ? [{ title: opts.meanings.shown ? copy.readerHideMeanings : copy.readerShowMeanings, run: () => opts.meanings!.set(!opts.meanings!.shown) }] : []),
    ...(opts.portion && !opts.portion.done ? [{ title: opts.portion.label, run: opts.portion.start }] : []),
  ];
}

/** The system action sheet on iOS, an alert elsewhere; both end with Cancel. */
export function showReaderMenu(items: MenuItem[]): void {
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...items.map((i) => i.title), copy.cancel], cancelButtonIndex: items.length },
      (index) => items[index]?.run(),
    );
    return;
  }
  Alert.alert('', undefined, [...items.map((i) => ({ text: i.title, onPress: i.run })), { text: copy.cancel, style: 'cancel' as const }]);
}
