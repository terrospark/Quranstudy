import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import React from 'react';
import { JourneyNative } from '../JourneyNative';
import { JourneySwift } from '../JourneySwift';
import { useInterfaceLanguage } from '../../../i18n/store';
import { useBookmarks } from '../../../state/bookmarks';
import { useWelcome } from '../../../state/welcome';
import { latinWordsOn, wordsOn } from '../../../test-utils/spokenText';

const mockProfile = {
  identity: { id: 'l1', kind: 'self', displayName: 'Aminu', avatarKey: null, level: 'reads_fluently', goal: 'daily_reading' },
  reading: { ayat_read: 120, points: 1200, seconds: 5400, chapters: [{ chapter: 1, read: 7, lastVerse: 7, lastDate: null }], last_position: '2:5' },
  habit: { goal: { unit: 'ayahs', amount: 5, fixed: false, max_daily_target: null }, consistency_28d: 75, goal_completion_28d: 60, qualifying_days_7: 5, qualifying_days_28: 21, weekly_consistent: true, last_qualifying_date: '2026-11-18' },
  vocabulary: { introduced: 12, retained: 9, total: 4817, due: 4, stages: {}, dimensions: { recognition: 0.8, meaning: null, context: 0.5, retention: 0.7 } },
  hifz: { memorized: 3, learning: 2, chapters: 1, juzs: 0 },
  todayPlan: null,
  analytics: { readingFrequency: 0.75, targetCompletion: 0.6, avgReadingSeconds: 1542, recallAccuracy: 0.73, contextualUnderstanding: 0.5, wordsIntroduced: 12, wordsRetained: 9, reviewDays28: 10 },
  algorithmVersion: '1.0.0',
};

const mockUseLearnerProfile = jest.fn((_learnerId: string | null) => ({ data: mockProfile, isLoading: false, error: null, refetch: jest.fn() }));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(() => Promise.resolve(null)),
    setItem: jest.fn(() => Promise.resolve()),
    removeItem: jest.fn(() => Promise.resolve()),
  },
}));
jest.mock('../../../api/client', () => ({ api: jest.fn() }));
jest.mock('../../../api/supabase', () => ({ supabase: null }));

jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: () => 'l1',
  useMe: () => ({ data: { learners: [] } }),
}));
jest.mock('../../../api/profile', () => ({
  useLearnerProfile: (learnerId: string | null) => mockUseLearnerProfile(learnerId),
}));

const mockDue = jest.fn(() => ({ data: [{ verseKey: '112:1' }, { verseKey: '112:2' }] as { verseKey: string }[] | undefined }));
jest.mock('../../../api/hifz', () => ({ useHifzDue: () => mockDue() }));

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));
const insets = { top: 47, right: 0, bottom: 34, left: 0 };
const frame = { x: 0, y: 0, width: 390, height: 844 };
const wrap = (el: React.ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

describe('Journey screens (QHVLE Phase 5)', () => {
  beforeEach(() => {
    mockUseLearnerProfile.mockReturnValue({ data: mockProfile, isLoading: false, error: null, refetch: jest.fn() });
  });

  it('renders the native Journey dashboard with profile stats', async () => {
    await render(wrap(<JourneyNative />));
    expect(screen.getByText('How your reading and memorizing are going.')).toBeTruthy();
    expect(screen.getByText('Consistency')).toBeTruthy();
    expect(screen.getByText('Portions completed')).toBeTruthy();
    expect(screen.getByLabelText('120')).toBeTruthy();
    expect(screen.getByText('Open Mushaf')).toBeTruthy();
    expect(screen.getByText('Not yet assessed')).toBeTruthy();
    expect(screen.getByTestId('journey-khatm-depth')).toBeTruthy();
    expect(screen.getByTestId('journey-telemetry')).toBeTruthy();
    // The algorithm lab is left out of the MVP.
    expect(screen.queryByTestId('journey-algorithm-lab')).toBeNull();
  });

  it('renders the SwiftUI Journey dashboard with profile stats', async () => {
    await render(wrap(<JourneySwift />));
    expect(screen.queryByTestId('journey-algorithm-lab')).toBeNull();
    expect(screen.getByText('How your reading and memorizing are going.')).toBeTruthy();
    expect(screen.getByText('Consistency')).toBeTruthy();
    expect(screen.getByText('Portions completed')).toBeTruthy();
    expect(screen.getByTestId('journey-khatm-depth')).toBeTruthy();
    expect(screen.getByTestId('khatmah-ring-svg')).toBeTruthy();
    expect(screen.getByText('Aminu')).toBeTruthy();
    // Detail sits in closed groups until tapped.
    expect(screen.queryByTestId('journey-telemetry')).toBeNull();
    await fireEvent.press(screen.getByTestId('journey-group-history-toggle'));
    expect(screen.getByTestId('journey-telemetry')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('journey-group-vocabulary-toggle'));
    expect(screen.getByTestId('journey-stages')).toBeTruthy();
    expect(screen.getAllByText('Not yet assessed').length).toBeGreaterThan(0);
  });

  const withStreak = (current: number) => ({
    ...mockProfile,
    streak: { current, longest: current, graceAvailable: false, lastCompleted: '2026-11-18' },
    badges: [{ badgeKey: 'first_khatmah', awardedAt: '2026-11-02T08:00:00.000Z' }],
  });

  it('lets VoiceOver into the SwiftUI Khatmah and habit cards', async () => {
    await render(wrap(<JourneySwift />));
    for (const id of ['journey-khatm-depth', 'journey-rings']) {
      const mods = (screen.getByTestId(id).props.modifiers ?? []) as { $type: string }[];
      expect(mods.map((m) => m.$type)).not.toContain('accessibilityElement');
    }
  });

  describe.each([
    ['native', JourneyNative],
    ['SwiftUI', JourneySwift],
  ])('Progress reads calmly (%s)', (_name, Screen) => {
    it('shows habit as two labelled bars, not rings', async () => {
      await render(wrap(<Screen />));
      expect(screen.getByTestId('journey-bar-consistency')).toBeTruthy();
      expect(screen.getByTestId('journey-bar-completion')).toBeTruthy();
      expect(screen.getAllByText('75%').length).toBeGreaterThan(0);
    });

    it('counts the ayat due on Start revision, not the words', async () => {
      const view = await render(wrap(<Screen />));
      expect(screen.getByLabelText('Start revision: 2')).toBeTruthy();
      expect(screen.queryByLabelText('Start revision: 4')).toBeNull();
      await view.unmount();
      mockDue.mockReturnValueOnce({ data: undefined });
      await render(wrap(<Screen />));
      expect(screen.getByLabelText('Start revision')).toBeTruthy();
      expect(screen.queryByText(/\(0\)/)).toBeNull();
    });

    it('gives both habit bars the same 28 days', async () => {
      await render(wrap(<Screen />));
      expect(screen.getByText('21 of the last 28 days')).toBeTruthy();
      expect(screen.getByText('17 of the last 28 days')).toBeTruthy(); // 60% of 28
      expect(screen.queryByText(/of the last 7 days/)).toBeNull();
    });

    it('never shows a streak of zero', async () => {
      mockUseLearnerProfile.mockReturnValue({ data: withStreak(0), isLoading: false, error: null, refetch: jest.fn() });
      await render(wrap(<Screen />));
      expect(screen.queryByText('0 days flowing')).toBeNull();
      expect(screen.queryByText('Current streak')).toBeNull();
      expect(screen.queryByText('Best streak')).toBeNull();
    });

    it('writes dates for people', async () => {
      mockUseLearnerProfile.mockReturnValue({ data: withStreak(4), isLoading: false, error: null, refetch: jest.fn() });
      await render(wrap(<Screen />));
      expect(screen.queryByText('2026-11-18')).toBeNull();
      expect(screen.getAllByText('Nov 18, 2026').length).toBeGreaterThan(0);
    });
  });
});

describe.each([
  ['native', JourneyNative],
  ['SwiftUI', JourneySwift],
])('Progress for someone who reads only Arabic (%s)', (_name, Screen) => {
  const full = {
    ...mockProfile,
    identity: { ...mockProfile.identity, createdAt: '2026-03-04T08:00:00.000Z' },
    streak: { current: 4, longest: 9, graceAvailable: true, lastCompleted: '2026-11-18' },
    activity: [
      { date: '2026-11-17', ayahsRead: 3, seconds: 600, dailyPortionCompleted: true, targetMet: true, restDay: false },
      { date: '2026-11-18', ayahsRead: 1, seconds: 60, dailyPortionCompleted: false, targetMet: false, restDay: false },
    ],
    vocabulary: { ...mockProfile.vocabulary, stageCounts: { unseen: 1, introduced: 2, learning: 3, developing: 4, established: 5, mastered: 6 }, establishedMastered: 11 },
    hifzDetail: { target: { scope: 'juz', memorizedInScope: 2, paceStatus: 'on_pace' } },
    badges: ['first_lesson', 'first_khatmah', 'unit_letters', 'unit_sounds', 'unit_joining', 'streak_7'].map((badgeKey) => ({ badgeKey, awardedAt: '2026-11-02T08:00:00.000Z' })),
    lessons: [{ id: 'x' }],
    planHistory: [{ id: 'p1', date: '2026-11-17', activitiesCompleted: 2, activitiesTotal: 3 }],
    todayPlan: { estimatedDurationMinutes: 12, vocabulary: { dueReviews: 3, newWords: 2, contextExercises: 1 } },
    reflection: { from: '2:255', to: '2:255' },
  };

  beforeEach(() => {
    useWelcome.setState({ done: true });
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    useBookmarks.setState({ memoDetails: { '1:1': { repsCompleted: 3, reviewsCount: 2 } } } as never);
    mockUseLearnerProfile.mockReturnValue({ data: full, isLoading: false, error: null, refetch: jest.fn() } as never);
  });
  afterEach(() => {
    useInterfaceLanguage.setState({ account: null, byLearner: {} });
    useBookmarks.setState({ memoDetails: {} } as never);
  });

  it('shows and says no Latin letters but the Learner’s name', async () => {
    await render(wrap(<Screen />));
    for (const id of ['hifz', 'vocabulary', 'history']) {
      const toggle = screen.queryByTestId(`journey-group-${id}-toggle`);
      if (toggle) await fireEvent.press(toggle);
    }
    for (const closed of screen.queryAllByLabelText(/، توسيع$/)) await fireEvent.press(closed);
    const words = wordsOn(screen.toJSON());
    expect(words).toContain('21 من آخر 28 يومًا');
    expect(words).toContain('وحدة الحروف');
    // The Learner's initial stands on the profile button.
    expect(latinWordsOn(screen.toJSON(), ['Aminu']).filter((s) => s !== 'A')).toEqual([]);
  });
});

describe('Progress on iPad', () => {
  beforeEach(() => {
    mockWidth = 834;
    mockUseLearnerProfile.mockReturnValue({ data: mockProfile, isLoading: false, error: null, refetch: jest.fn() });
  });
  afterEach(() => {
    mockWidth = 390;
  });

  it.each([
    ['native', JourneyNative, 'journey-stacks', ['journey-khatm-depth', 'journey-rings', 'journey-start-revision'], ['journey-telemetry']],
    ['SwiftUI', JourneySwift, 'swift-two-stacks', ['journey-khatm-depth'], ['journey-rings', 'journey-group-hifz', 'journey-group-history']],
  ] as const)('cuts the same list once into two columns (%s)', async (_name, Screen, id, left, right) => {
    await render(wrap(<Screen />));
    const [first, second] = screen.getByTestId(id).children as unknown as Parameters<typeof within>[0][];
    for (const card of left) expect(within(first!).getByTestId(card)).toBeTruthy();
    for (const card of right) expect(within(second!).getByTestId(card)).toBeTruthy();
  });

  it('keeps an opened group open when the iPad goes to one column (SwiftUI)', async () => {
    await render(wrap(<JourneySwift />));
    expect(screen.queryByTestId('journey-hifz')).toBeNull();
    await fireEvent.press(screen.getByTestId('journey-group-hifz-toggle'));
    expect(screen.getByTestId('journey-hifz')).toBeTruthy();
    mockWidth = 390;
    await screen.rerender(wrap(<JourneySwift />));
    expect(screen.queryByTestId('swift-two-stacks')).toBeNull();
    expect(screen.getByTestId('journey-hifz')).toBeTruthy();
  });
});
