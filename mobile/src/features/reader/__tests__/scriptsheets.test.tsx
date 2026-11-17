import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAyahRoots } from '../../../api/roots';
import { AyahWordsSheet } from '../AyahWordsSheet';
import { useReaderSettings } from '../readerSettings';
import { WordSheet } from '../WordSheet';
import { useVerse } from '../useVerse';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/roots', () => ({
  useAyahRoots: jest.fn(),
  useWordRoot: () => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() }),
  useWordGrammar: () => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() }),
  useLemma: () => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() }),
  isRootsUnavailable: () => false,
}));
jest.mock('../../../api/vocab', () => ({
  useKnownWords: () => ({ data: { lemmas: [] } }),
  useVocabWord: () => ({ data: undefined }),
  useStartWord: () => ({ mutate: jest.fn(), isPending: false, isSuccess: false }),
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => null }));
jest.mock('../useVerse', () => ({ useVerse: jest.fn() }));

jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);


const frame = { x: 0, y: 0, width: 390, height: 844 };
const wrap = (el: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>{el}</SafeAreaProvider>
);
const w = (position: number, uthmani: string, indopak: string | undefined, gloss: string) => ({
  position,
  charType: 'word',
  textUthmani: uthmani,
  textIndopak: indopak,
  translation: { text: gloss },
  transliteration: { text: '' },
  audioUrl: null,
  location: `1:2:${position}`,
});
const verse = { verseKey: '1:2', words: [w(1, 'ٱلْحَمْدُ', 'اَلْحَمْدُ', 'All praises'), w(2, 'لِلَّهِ', undefined, '(be) to Allah')] };

beforeEach(() => {
  jest.clearAllMocks();
  useReaderSettings.setState({ script: 'uthmani' });
  (useVerse as jest.Mock).mockReturnValue({ verse, settled: true, error: null, refetch: jest.fn() });
  (useAyahRoots as jest.Mock).mockReturnValue({ data: [], error: null, isPending: false });
});

describe('the word sheet follows the script', () => {
  it('Uthmani in Amiri Quran, IndoPak in the Nastaliq face', async () => {
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(StyleSheet.flatten(screen.getByText('ٱلْحَمْدُ').props.style).fontFamily).toBe('AmiriQuran');
    await screen.unmount();
    useReaderSettings.setState({ script: 'indopak' });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.queryByText('ٱلْحَمْدُ')).toBeNull();
    expect(StyleSheet.flatten(screen.getByText('اَلْحَمْدُ').props.style).fontFamily).toBe('NotoNastaliqUrdu');
  });

  it('a word with no IndoPak spelling shows the Uthmani one', async () => {
    useReaderSettings.setState({ script: 'indopak' });
    await render(wrap(<WordSheet loc="1:2:2" />));
    expect(screen.getByText('لِلَّهِ')).toBeTruthy();
  });
});

describe('the ayah words sheet follows the script', () => {
  it('lists the IndoPak spelling in the Nastaliq face, and reads it aloud', async () => {
    useReaderSettings.setState({ script: 'indopak' });
    await render(wrap(<AyahWordsSheet verseKey="1:2" />));
    expect(StyleSheet.flatten(screen.getByText('اَلْحَمْدُ').props.style).fontFamily).toBe('NotoNastaliqUrdu');
    expect(screen.getByRole('button', { name: /^اَلْحَمْدُ: All praises/ })).toBeTruthy();
    // A word with no IndoPak spelling shows its Uthmani one; the face still follows the setting.
    expect(StyleSheet.flatten(screen.getByText('لِلَّهِ').props.style).fontFamily).toBe('NotoNastaliqUrdu');
  });
});
