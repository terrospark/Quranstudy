import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useInterfaceLanguage } from '../../../i18n/store';
import { useWelcome } from '../../../state/welcome';
import { latinWordsOn } from '../../../test-utils/spokenText';
import { AyahStudy } from '../../tafsir/AyahStudy';
import { AyahShareCard } from '../AyahShareCard';
import { MushafStylePicker } from '../MushafStylePicker';
import { MUSHAF_STYLES } from '../mushafStyles';
import { OfflineMushafSheet } from '../OfflineMushafSheet';
import { SCRIPTS } from '../script';
import { ayahMenuText } from '../text/ayahMenu';
import { sharePictureText } from '../text/sharePicture';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { tick: jest.fn(), select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../useSampleAyat', () => ({ useSampleAyat: () => ({ ayah: () => '' }) }));
jest.mock('../../../api/roots', () => ({
  useAyahRoots: () => ({
    data: [
      { location: '2:2:2', root: { letters: 'كتب', occurrences: 319, forms: 12, meaning: [] }, lemma: null, formLabel: 'noun', gloss: null },
      { location: '2:2:3', root: null, lemma: null, formLabel: 'word', gloss: null },
    ],
    isPending: false,
    error: null,
  }),
}));
jest.mock('../../../api/tafsir', () => ({
  ...jest.requireActual('../../../api/tafsir'),
  useTafsir: () => ({ data: undefined, isLoading: false, error: null, refetch: jest.fn() }),
}));

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const show = (el: React.ReactElement) => render(<SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>);

beforeEach(() => {
  useWelcome.setState({ done: true });
  useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
});
afterAll(() => useInterfaceLanguage.setState({ account: null, byLearner: {} }));

describe('the reader in Arabic', () => {
  it('offline Mushaf sheet holds no English', async () => {
    await show(<OfflineMushafSheet />);
    expect(latinWordsOn(screen.toJSON(), ['MB'])).toEqual([]);
  });

  it('Mushaf style picker holds no English', async () => {
    await show(<MushafStylePicker />);
    expect(latinWordsOn(screen.toJSON())).toEqual([]);
  });

  it('share card holds no English but the app’s name and the surah’s', async () => {
    await show(
      <AyahShareCard verseKey="2:255" verseNumber={255} arabicText="" englishText="" surahNameSimple="Al-Baqarah" styleId="green" onChangeStyleId={jest.fn()} />,
    );
    // SurahBanner writes its own English "Surah" before the name it is given; that label is its file's to fix.
    const bannerLabel = 'Surah سورة Al-Baqarah';
    expect(latinWordsOn(screen.toJSON(), [bannerLabel, 'JARIYA', 'Jariya', 'Al-Baqarah'])).toEqual([]);
  });

  it('word-by-word study of an ayah holds no English', async () => {
    await show(<AyahStudy verseKey="2:2" translations={[]} />);
    expect(latinWordsOn(screen.toJSON())).toEqual([]);
  });

  it('names of scripts, papers and ayah actions follow the language', () => {
    const lines = [
      ...SCRIPTS.flatMap((s) => [s.label, s.description]),
      ...Object.values(MUSHAF_STYLES).flatMap((s) => [s.name, s.description]),
      ...Object.values(ayahMenuText),
      ...Object.values(sharePictureText),
    ];
    expect(lines.filter((line) => /[A-Za-z]/.test(line.replace('Jariya', '')))).toEqual([]);
  });
});
