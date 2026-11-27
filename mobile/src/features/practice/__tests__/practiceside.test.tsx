import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useGrammarCatalog, useGrammarProgress, type GrammarCatalog, type GrammarTopic } from '../../../api/grammar';
import { useActiveLearnerId, useHifzSummary, useMe, useChapters } from '../../../api/queries';
import { useVocabSummary } from '../../../api/vocab';
import { copy } from '../../../copy';
import { usePracticeSide } from '../../../state/practiceSide';
import { LearnSwift } from '../../../screens/learn/LearnSwift';
import { LearnNative } from '../../../screens/learn/LearnNative';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useHifzSummary: jest.fn(),
  useMe: jest.fn(),
}));
jest.mock('../../../api/quranLessons', () => ({
  useQuranLessons: () => ({ data: { version: 1, stages: [{ stage: 1, title: 'Foundations', coverageLabel: '~50%', description: '' }], lessons: [{ id: 'stage1-lesson-1', stage: 1, order: 1, title: 'In the Name & Praise', arabicTitle: '', subtitle: 'Al-Fatihah', estimatedMinutes: 4, teach: [], practice: [], apply: { chapter: 1, verse: 2, verseKey: '1:2', caption: '', translation: '', words: [] } }] } }),
  useQuranLessonProgress: () => ({ data: { completedIds: [] } }),
  useUnlockedAyahs: () => ({ data: { unlockedAyahs: [] } }),
}));
jest.mock('../../../api/vocab', () => ({ ...jest.requireActual('../../../api/vocab'), useVocabSummary: jest.fn() }));
jest.mock('../../../api/grammar', () => ({
  ...jest.requireActual('../../../api/grammar'),
  useGrammarCatalog: jest.fn(),
  useGrammarProgress: jest.fn(),
}));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), refresh: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
// The Words side is not under test; these stand in for the parts that need their own data.
jest.mock('../../memorize/SummaryChips', () => ({ SummaryChips: () => null, ReviewButton: () => null }));
jest.mock('../../memorize/TargetCard', () => ({ TargetCard: () => null }));
jest.mock('../../memorize/QuranSky', () => ({ QuranSky: () => null }));
jest.mock('../../../ui/ProfileButton', () => ({ ProfileButton: () => null }));
jest.mock('../../../ui/swift', () => ({
  ...jest.requireActual('../../../ui/swift'),
  ProfileToolbarButton: () => null,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const topic = (id: string, order: number): GrammarTopic => ({
  id,
  level: 'beginner',
  order,
  title: `Topic ${id}`,
  arabicTerm: 'الاِسْم',
  transliteration: `al-${id}`,
  rule: `Rule of ${id}`,
  examples: [
    { arabic: 'كِتَابٌ', english: 'a book' },
    { arabic: 'قَلَمٌ', english: 'a pen' },
  ],
});
const catalog: GrammarCatalog = { version: 1, topics: [topic('t1', 1), topic('t2', 2)], items: [], byId: new Map() };
const query = <T,>(data: T) => ({ data, error: null, isLoading: false, refetch: jest.fn() });
const summary = { mastered: 4, learning: 2, remaining: 94, total: 100, due: 3, coverage: { mastered: 0.1, learning: 0.05 } };

const wrap = (ui: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    {ui}
  </SafeAreaProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  usePracticeSide.setState({ side: 'words' });
  (useMe as jest.Mock).mockReturnValue(query({ id: 'u1' }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue(query([]));
  (useHifzSummary as jest.Mock).mockReturnValue(query(undefined));
  (useVocabSummary as jest.Mock).mockReturnValue(query(summary));
  (useGrammarCatalog as jest.Mock).mockReturnValue(query(catalog));
  (useGrammarProgress as jest.Mock).mockReturnValue(query({ topics: {}, items: {} }));
});

describe('Learn Words | Grammar switch (React Native)', () => {
  it('opens on Words, and Grammar shows the topics and remembers the choice', async () => {
    await render(wrap(<LearnNative />));
    expect(screen.getByRole('button', { name: 'Quick practice' })).toBeTruthy();
    expect(screen.queryByText('Topic t1')).toBeNull();
    expect(screen.getByRole('radio', { name: copy.practiceWords }).props.accessibilityState).toMatchObject({ selected: true });

    await fireEvent.press(screen.getByRole('radio', { name: copy.practiceGrammar }));
    expect(usePracticeSide.getState().side).toBe('grammar');
    expect(screen.getByText('Topic t1')).toBeTruthy();
    expect(screen.getByText('Topic t2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quick practice' })).toBeNull();

    await fireEvent.press(screen.getByRole('radio', { name: copy.practiceWords }));
    expect(usePracticeSide.getState().side).toBe('words');
    expect(screen.getByRole('button', { name: 'Quick practice' })).toBeTruthy();
    expect(screen.queryByText('Topic t1')).toBeNull();
  });

  it('a remembered Grammar side opens on Grammar', async () => {
    await act(async () => usePracticeSide.setState({ side: 'grammar' }));
    await render(wrap(<LearnNative />));
    expect(screen.getByText('Topic t1')).toBeTruthy();
    expect(screen.getByRole('radio', { name: copy.practiceGrammar }).props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe('Learn Words | Grammar switch (SwiftUI)', () => {
  it('Grammar shows the topics, Words brings the practice list back, and each is remembered', async () => {
    await render(wrap(<LearnSwift />));
    expect(screen.queryByText('Topic t1')).toBeNull();
    expect(screen.getByRole('radio', { name: copy.practiceWords }).props.accessibilityState).toMatchObject({ selected: true });

    await fireEvent.press(screen.getByRole('radio', { name: copy.practiceGrammar }));
    expect(usePracticeSide.getState().side).toBe('grammar');
    expect(screen.getByTestId('grammar-home-swift')).toBeTruthy();

    await fireEvent.press(screen.getByRole('radio', { name: copy.practiceWords }));
    expect(usePracticeSide.getState().side).toBe('words');
    expect(screen.queryByTestId('grammar-home-swift')).toBeNull();
  });

  it('a remembered Grammar side opens on Grammar', async () => {
    await act(async () => usePracticeSide.setState({ side: 'grammar' }));
    await render(wrap(<LearnSwift />));
    expect(screen.getByTestId('grammar-home-swift')).toBeTruthy();
    expect(screen.getByRole('radio', { name: copy.practiceGrammar }).props.accessibilityState).toMatchObject({ selected: true });
  });
});
