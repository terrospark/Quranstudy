import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { dueNudge, NUDGE_READING_DAYS, useGuestNudges } from '../guestNudges';
import { GUEST_CTA, GUEST_PREVIEW_LINE, LockedPreview } from '../GuestCards';
import { GuestPractice } from '../GuestTabs';
import { router } from 'expo-router';
import { useQuranLessons } from '../../../api/quranLessons';
import { copy } from '../../../copy';
import { useAuth } from '../../../state/auth';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('../../../api/quranLessons', () => ({ useQuranLessons: jest.fn() }));

const fresh = { readDays: [], bookmarkSaved: false, shown: {} };

beforeEach(() => useGuestNudges.setState(fresh));

describe('LockedPreview', () => {
  it('explains what an account adds and offers one way in', async () => {
    await render(<LockedPreview rows={['Reading streak', 'Ayat read']} />);
    expect(screen.getByText(GUEST_PREVIEW_LINE)).toBeTruthy();
    expect(screen.getByRole('button', { name: GUEST_CTA })).toBeTruthy();
  });
});

describe('GuestPractice', () => {
  const first = (extra: object = {}) => ({
    id: 'stage1-lesson-1',
    stage: 1,
    order: 1,
    title: 'In the Name & Praise',
    arabicTitle: '',
    subtitle: '',
    estimatedMinutes: 4,
    teach: [],
    practice: [],
    ...extra,
  });
  const course = (lessons: object[]) =>
    (useQuranLessons as jest.Mock).mockReturnValue({ data: { version: 1, stages: [], lessons } });
  const show = async () => {
    useAuth.getState().set('out');
    await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <QueryClientProvider client={new QueryClient()}>
          <GuestPractice title="Learn" />
        </QueryClientProvider>
      </SafeAreaProvider>,
    );
  };

  it('offers the first lesson with its title and minutes read from the course, and no Playground', async () => {
    course([first({ id: 'later', order: 2, title: 'Later' }), first()]);
    await show();
    expect(screen.getByText(copy.guestTryEyebrow)).toBeTruthy();
    expect(screen.getByText(copy.guestTryTitle)).toBeTruthy();
    expect(screen.getByText(copy.guestTryBody)).toBeTruthy();
    expect(screen.getByText(copy.lessonMinutes(4))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.guestTryLesson('In the Name & Praise') }));
    expect(router.push).toHaveBeenCalledWith('/practice/lesson?id=stage1-lesson-1');
    expect(screen.queryByRole('button', { name: 'Open Ayah Grammar Playground' })).toBeNull();
    expect(screen.queryByText(/explore grammar on any ayah/)).toBeNull();
  });

  it('shows no minutes when the course gives none', async () => {
    course([first({ estimatedMinutes: undefined })]);
    await show();
    expect(screen.getByRole('button', { name: copy.guestTryLesson('In the Name & Praise') })).toBeTruthy();
    expect(screen.queryByText(/minute/)).toBeNull();
  });

  it('offers no lesson button until the course has loaded, rather than a made-up title', async () => {
    (useQuranLessons as jest.Mock).mockReturnValue({ data: undefined });
    await show();
    expect(screen.getByText(copy.guestTryTitle)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /lesson 1/i })).toBeNull();
  });
});

describe('guest nudges', () => {
  it('shows nothing to a new reader', () => {
    expect(dueNudge(fresh)).toBeNull();
  });

  it('invites after a few distinct days of reading, never on the same day twice', () => {
    const { noteReadingDay } = useGuestNudges.getState();
    for (let i = 0; i < 5; i++) noteReadingDay('2026-11-20');
    expect(useGuestNudges.getState().readDays).toHaveLength(1);
    noteReadingDay('2026-11-21');
    expect(dueNudge(useGuestNudges.getState())).toBeNull();
    noteReadingDay('2026-11-22');
    expect(useGuestNudges.getState().readDays).toHaveLength(NUDGE_READING_DAYS);
    expect(dueNudge(useGuestNudges.getState())).toBe('days');
  });

  it('invites after the first bookmark, before the days of reading', () => {
    useGuestNudges.setState({ readDays: ['a', 'b', 'c'] });
    useGuestNudges.getState().noteBookmark();
    expect(dueNudge(useGuestNudges.getState())).toBe('bookmark');
  });

  it('shows each invitation once, then never again', () => {
    useGuestNudges.setState({ readDays: ['a', 'b', 'c'], bookmarkSaved: true });
    act(() => useGuestNudges.getState().dismiss('bookmark'));
    expect(dueNudge(useGuestNudges.getState())).toBe('days');
    act(() => useGuestNudges.getState().dismiss('days'));
    expect(dueNudge(useGuestNudges.getState())).toBeNull();
  });
});

describe('guest auth state', () => {
  it('starts unknown and records signed-out', () => {
    useAuth.getState().set('out');
    expect(useAuth.getState().state).toBe('out');
  });
});
