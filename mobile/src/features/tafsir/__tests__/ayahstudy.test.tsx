import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useAyahRoots } from '../../../api/roots';
import { useTafsir } from '../../../api/tafsir';
import { copy } from '../../../copy';
import { AyahStudy } from '../AyahStudy';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../api/roots', () => ({
  useAyahRoots: jest.fn(() => ({
    data: [
      {
        location: '2:2:2',
        root: { letters: 'كتب', occurrences: 319, forms: 12, meaning: ['to write', 'book', 'decree'] },
        lemma: 'كِتَٰب',
        formLabel: 'noun',
        gloss: 'the Book',
      },
      {
        location: '2:2:3',
        root: null,
        lemma: 'لَا',
        formLabel: 'word',
        gloss: 'no',
      },
    ],
    isPending: false,
    error: null,
  })),
}));
jest.mock('../../../api/tafsir', () => ({
  ...jest.requireActual('../../../api/tafsir'),
  useTafsir: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const group = ['2:2', '2:3', '2:4', '2:5'];
const translations = [{ id: 20, text: 'Who believe in the unseen' }];

beforeEach(() => {
  (router.push as jest.Mock).mockClear();
  (useTafsir as jest.Mock).mockReset();
  (useTafsir as jest.Mock).mockImplementation((level: string, key: string, enabled: boolean) =>
    enabled
      ? { data: { level, source: 'Tazkirul Quran', verseKey: key, covers: group, html: '<p>Guidance for the sincere</p>' }, isLoading: false, error: null, refetch: jest.fn() }
      : { data: undefined, isLoading: false, error: null, refetch: jest.fn() },
  );
});

describe('AyahStudy', () => {
  it('shows the translation and does not fetch tafsir until the tab is chosen', async () => {
    await render(<AyahStudy verseKey="2:2" translations={translations} />);
    expect(screen.getByText('Who believe in the unseen')).toBeTruthy();
    expect((useTafsir as jest.Mock).mock.calls.every((c) => c[2] === false && c[3] === 'en')).toBe(true);
  });

  it('shows the simple passage on the first ayah of its group, with read more at Moderate', async () => {
    await render(<AyahStudy verseKey="2:2" translations={translations} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Tafsir' }));
    expect(useTafsir).toHaveBeenLastCalledWith('simple', '2:2', true, 'en');
    expect(screen.getByText('Guidance for the sincere')).toBeTruthy();
    expect(screen.queryByText('Who believe in the unseen')).toBeNull();
    await fireEvent.press(screen.getByText('Read more ›'));
    expect(router.push).toHaveBeenCalledWith('/reader/tafsir?key=2:2&level=moderate');
  });

  it('points later ayahs of a group back to the first', async () => {
    await render(<AyahStudy verseKey="2:4" translations={translations} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Tafsir' }));
    expect(screen.queryByText('Guidance for the sincere')).toBeNull();
    await fireEvent.press(screen.getByText('Explained with ayah 2:2 ›'));
    expect(router.push).toHaveBeenCalledWith('/reader/tafsir?key=2:2&level=simple');
  });

  it('goes back to the translation', async () => {
    await render(<AyahStudy verseKey="2:2" translations={translations} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Tafsir' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Translation' }));
    expect(screen.getByText('Who believe in the unseen')).toBeTruthy();
  });

  it('shows detailed triliteral root cards, corpus frequency, morphology badges, and particles on the Roots tab', async () => {
    await render(<AyahStudy verseKey="2:2" translations={translations} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Roots' }));
    expect(useAyahRoots).toHaveBeenCalledWith('2:2', true);
    expect(screen.getByText('1 Triliteral Root · 2 Words')).toBeTruthy();
    expect(screen.getByText('ك ت ب')).toBeTruthy();
    expect(screen.getByText('to write · book · decree')).toBeTruthy();
    expect(screen.getByText(copy.countTimes(319))).toBeTruthy();
    expect(screen.getByText('Noun')).toBeTruthy();
    expect(screen.getByText('Particles & Pronouns in this Ayah')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Explore root ك ت ب' }));
    expect(router.push).toHaveBeenCalledWith('/root/%D9%83%D8%AA%D8%A8');

    await fireEvent.press(screen.getByTestId('inline-root-card-2:2:2'));
    expect(router.push).toHaveBeenCalledWith('/reader/word?loc=2:2:2');
  });

  it('names the third tab from copy', async () => {
    await render(<AyahStudy verseKey="2:2" translations={translations} />);
    expect(screen.getByRole('tab', { name: copy.rootsTab })).toBeTruthy();
  });

  it('a root row shows the word, its meaning, the spaced letters and how many times the root appears', async () => {
    await render(<AyahStudy verseKey="2:2" translations={translations} />);
    await fireEvent.press(screen.getByRole('tab', { name: copy.rootsTab }));
    const card = within(screen.getByTestId('inline-root-card-2:2:2'));
    expect(card.getAllByText('كِتَٰب').length).toBeGreaterThan(0);
    expect(card.getByText('“the Book”')).toBeTruthy();
    expect(card.getByText('ك ت ب')).toBeTruthy();
    expect(card.getByText(copy.countTimes(319))).toBeTruthy();
    expect(card.queryByText(/in Qur’an/)).toBeNull();
  });

  it('a word with no root has no letters and no count', async () => {
    await render(<AyahStudy verseKey="2:2" translations={translations} />);
    await fireEvent.press(screen.getByRole('tab', { name: copy.rootsTab }));
    expect(screen.queryByTestId('inline-root-card-2:2:3')).toBeNull();
    expect(screen.getAllByText(/^\d+ times?$/)).toHaveLength(1);
    expect(screen.getAllByText('ك ت ب')).toHaveLength(1);
  });
});
