import { ActionSheetIOS, Alert, Platform } from 'react-native';
import { copy } from '../../copy';

export interface MenuItem {
  title: string;
  run: () => void;
}

/** What the reader's three-dot button offers. */
export function readerMenuItems(opts: {
  showTranslation: boolean;
  setShowTranslation: (show: boolean) => void;
  push: (path: string) => void;
  infoPath?: string;
  onTafsir?: () => void;
  onBookmark?: () => void;
}): MenuItem[] {
  return [
    ...(opts.onTafsir ? [{ title: copy.readerTafsir, run: opts.onTafsir }] : []),
    { title: 'Surah information', run: () => opts.push(opts.infoPath ?? '/reader/info') },
    { title: copy.readerMap, run: () => opts.push('/reader/map') },
    { title: 'Search', run: () => opts.push('/search') },
    ...(opts.onBookmark ? [{ title: 'Bookmark', run: opts.onBookmark }] : []),
    {
      title: opts.showTranslation ? copy.hideTranslation : copy.showTranslation,
      run: () => opts.setShowTranslation(!opts.showTranslation),
    },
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
