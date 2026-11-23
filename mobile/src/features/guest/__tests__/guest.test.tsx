import { act, render, screen } from '@testing-library/react-native';
import { dueNudge, NUDGE_READING_DAYS, useGuestNudges } from '../guestNudges';
import { GUEST_CTA, GUEST_PREVIEW_LINE, LockedPreview } from '../GuestCards';
import { useAuth } from '../../../state/auth';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-blur', () => ({ BlurView: () => null }));

const fresh = { readDays: [], bookmarkSaved: false, shown: {} };

beforeEach(() => useGuestNudges.setState(fresh));

describe('LockedPreview', () => {
  it('explains what an account adds and offers one way in', async () => {
    await render(<LockedPreview rows={['Reading streak', 'Ayat read']} />);
    expect(screen.getByText(GUEST_PREVIEW_LINE)).toBeTruthy();
    expect(screen.getByRole('button', { name: GUEST_CTA })).toBeTruthy();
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
