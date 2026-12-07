import { copy } from '../../../copy';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ReminderSettingsPanel } from '../ReminderSettings';
import { useReminderSettings, type ReminderRowModel } from '../../reminders/useReminderSettings';

jest.mock('../../reminders/useReminderSettings');
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mocked = useReminderSettings as jest.MockedFunction<typeof useReminderSettings>;

const OPTIONS = [
  { value: 'Fajr:15', label: '15 min after Fajr' },
  { value: 'Isha:60', label: '60 min after Isha' },
  { value: 'time', label: 'At a set time' },
];

function row(kind: 'portion' | 'review', over: Partial<ReminderRowModel> = {}): ReminderRowModel {
  return {
    kind,
    label: kind === 'portion' ? 'Daily Portion reminder' : 'Review reminder',
    enabled: false,
    toggle: jest.fn(async () => {}),
    whenOptions: OPTIONS,
    whenValue: 'Fajr:15',
    setWhen: jest.fn(),
    time: null,
    earlier: jest.fn(),
    later: jest.fn(),
    ...over,
  };
}

function model(over: Partial<ReturnType<typeof useReminderSettings>> = {}) {
  return {
    available: 'ready' as const,
    permissionOff: false,
    rows: [row('portion'), row('review')],
    openSystemSettings: jest.fn(),
    ...over,
  };
}

describe('ReminderSettingsPanel', () => {
  it('turning a switch on calls toggle(true)', async () => {
    const m = model();
    mocked.mockReturnValue(m);
    await render(<ReminderSettingsPanel />);
    await fireEvent(screen.getByLabelText('Daily Portion reminder'), 'valueChange', true);
    expect(m.rows[0].toggle).toHaveBeenCalledWith(true);
    expect(m.rows[1].toggle).not.toHaveBeenCalled();
  });

  it('hides the options while off and shows them while on', async () => {
    mocked.mockReturnValue(model());
    const { unmount } = await render(<ReminderSettingsPanel />);
    expect(screen.queryByLabelText('When')).toBeNull();
    await unmount();

    mocked.mockReturnValue(model({ rows: [row('portion', { enabled: true }), row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getAllByLabelText('When')).toHaveLength(1);
  });

  it('shows the current option on the row, including a non-first value', async () => {
    mocked.mockReturnValue(model({ rows: [row('portion', { enabled: true, whenValue: 'Isha:60' }), row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getByText('60 min after Isha')).toBeTruthy();
    expect(screen.queryByText('15 min after Fajr')).toBeNull();
  });

  it('shows "At a set time" on the row when the anchor is a time', async () => {
    mocked.mockReturnValue(model({ rows: [row('portion', { enabled: true, whenValue: 'time', time: '07:00' }), row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getByText('At a set time')).toBeTruthy();
  });

  it('picking an option in the sheet calls setWhen and closes the sheet', async () => {
    const portion = row('portion', { enabled: true });
    mocked.mockReturnValue(model({ rows: [portion, row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.queryByRole('radio', { name: '60 min after Isha' })).toBeNull();
    await fireEvent.press(screen.getByLabelText('When'));
    await fireEvent.press(screen.getByRole('radio', { name: '60 min after Isha' }));
    expect(portion.setWhen).toHaveBeenCalledWith('Isha:60');
    expect(screen.queryByRole('radio', { name: '60 min after Isha' })).toBeNull();
  });

  it('marks the current option selected and does not call setWhen when it is pressed again', async () => {
    const portion = row('portion', { enabled: true, whenValue: 'Isha:60' });
    mocked.mockReturnValue(model({ rows: [portion, row('review')] }));
    await render(<ReminderSettingsPanel />);
    await fireEvent.press(screen.getByLabelText('When'));
    const current = screen.getByRole('radio', { name: '60 min after Isha' });
    expect(current.props.accessibilityState).toMatchObject({ selected: true, checked: true });
    expect(screen.getByRole('radio', { name: '15 min after Fajr' }).props.accessibilityState).toMatchObject({ selected: false, checked: false });
    await fireEvent.press(current);
    expect(portion.setWhen).not.toHaveBeenCalled();
    expect(screen.queryByRole('radio', { name: '60 min after Isha' })).toBeNull();
  });

  it('shows the earlier/later buttons for a set time and calls them', async () => {
    const portion = row('portion', { enabled: true, whenValue: 'time', time: '07:00' });
    mocked.mockReturnValue(model({ rows: [portion, row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getByText('07:00')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Daily Portion reminder, 15 minutes later'));
    expect(portion.later).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText('Daily Portion reminder, 15 minutes earlier'));
    expect(portion.earlier).toHaveBeenCalledTimes(1);
  });

  it('tells the two reminders\' step buttons apart', async () => {
    const at = (kind: 'portion' | 'review') => row(kind, { enabled: true, whenValue: 'time', time: '07:00' });
    mocked.mockReturnValue(model({ rows: [at('portion'), at('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getByLabelText('Review reminder, 15 minutes earlier')).toBeTruthy();
    expect(screen.getByLabelText('Daily Portion reminder, 15 minutes later')).toBeTruthy();
  });

  it('shows the "off by default" hint only while the switch is off', async () => {
    mocked.mockReturnValue(model());
    const { unmount } = await render(<ReminderSettingsPanel />);
    expect(screen.getAllByText(copy.reminderHint)).toHaveLength(2);
    await unmount();
    mocked.mockReturnValue(model({ rows: [row('portion', { enabled: true }), row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getAllByText(copy.reminderHint)).toHaveLength(1);
  });

  it('has no time stepper for a prayer anchor', async () => {
    mocked.mockReturnValue(model({ rows: [row('portion', { enabled: true }), row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.queryByLabelText(/15 minutes later/)).toBeNull();
  });

  it('shows the permission note and Open Settings when permission is off', async () => {
    const m = model({ permissionOff: true });
    mocked.mockReturnValue(m);
    await render(<ReminderSettingsPanel />);
    expect(screen.getByText('Notifications are off for Jariya. You can turn them on in Settings.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Open Settings' }));
    expect(m.openSystemSettings).toHaveBeenCalledTimes(1);
  });

  it('does not show the permission note otherwise', async () => {
    mocked.mockReturnValue(model());
    await render(<ReminderSettingsPanel />);
    expect(screen.queryByText('Open Settings')).toBeNull();
  });

  it('shows the sign-in line and no profile reminders for a guest', async () => {
    mocked.mockReturnValue(model({ available: 'guest', rows: [] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getByText('Sign in to get Daily Portion reminders')).toBeTruthy();
    expect(screen.queryByLabelText('Daily Portion reminder')).toBeNull();
    // The ayah of the day is kept on the device, so a guest can still switch it on.
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(screen.getByTestId('ayah-of-day-switch')).toBeTruthy();
  });

  it('shows a loading state, with no controls, while loading', async () => {
    mocked.mockReturnValue(model({ available: 'loading', rows: [] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByText('Sign in to get Daily Portion reminders')).toBeNull();
  });

  it('can bring the first-open reminders pop-up back', async () => {
    const { useWelcome } = require('../../../state/welcome');
    useWelcome.setState({ remindersAsked: true });
    mocked.mockReturnValue(model());
    await render(<ReminderSettingsPanel />);
    await fireEvent.press(screen.getByText(copy.firstRunAgain));
    expect(useWelcome.getState().remindersAsked).toBe(false);
  });

  it('Ayah of the day is off until switched on, and stays off when notifications are refused', async () => {
    const { useAyahOfDay } = require('../../reminders/ayahOfDay');
    const permission = require('../../../notifications/permission');
    useAyahOfDay.setState({ enabled: false });
    const ask = jest.spyOn(permission, 'ensureNotificationPermission').mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await render(<ReminderSettingsPanel />);
    const toggle = () => screen.getByTestId('ayah-of-day-switch');
    expect(toggle().props.value).toBe(false);
    await fireEvent(toggle(), 'valueChange', true);
    await waitFor(() => expect(ask).toHaveBeenCalledWith({ ask: true }));
    expect(useAyahOfDay.getState().enabled).toBe(false);
    await fireEvent(toggle(), 'valueChange', true);
    await waitFor(() => expect(useAyahOfDay.getState().enabled).toBe(true));
    ask.mockRestore();
  });

  it('switched on, Ayah of the day offers the prayer, the delay, the days and lock-screen privacy', async () => {
    const { useAyahOfDay, AYAH_OF_DAY_DEFAULTS } = require('../../reminders/ayahOfDay');
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS, enabled: false });
    await render(<ReminderSettingsPanel />);
    expect(screen.queryByTestId('ayah-of-day-options')).toBeNull();
    await act(async () => useAyahOfDay.setState({ enabled: true }));
    expect(screen.getByTestId('ayah-of-day-options')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ayah-of-day-prayer-Maghrib'));
    await fireEvent.press(screen.getByTestId('ayah-of-day-after-30'));
    await fireEvent.press(screen.getByTestId('ayah-of-day-day-5'));
    expect(useAyahOfDay.getState()).toMatchObject({ prayer: 'Maghrib', after: 30 });
    expect(useAyahOfDay.getState().days[5]).toBe(false);
    expect(screen.getByTestId('ayah-of-day-ref')).toBeTruthy();
    await fireEvent(screen.getByTestId('ayah-of-day-hide'), 'valueChange', true);
    expect(useAyahOfDay.getState().hideOnLock).toBe(true);
    expect(screen.queryByTestId('ayah-of-day-ref')).toBeNull();
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS, enabled: false });
  });

  it('Ayah of the day can come at a set time, moved a quarter hour at a time', async () => {
    const { useAyahOfDay, AYAH_OF_DAY_DEFAULTS } = require('../../reminders/ayahOfDay');
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS, enabled: true });
    await render(<ReminderSettingsPanel />);
    // After a prayer is the default; the clock stepper only shows for a set time.
    expect(screen.getByTestId('ayah-of-day-when-prayer').props.accessibilityState.selected).toBe(true);
    expect(screen.queryByTestId('ayah-of-day-time')).toBeNull();
    await fireEvent.press(screen.getByTestId('ayah-of-day-when-time'));
    expect(useAyahOfDay.getState().when).toBe('time');
    expect(screen.queryByTestId('ayah-of-day-prayer-Fajr')).toBeNull();
    expect(screen.getByTestId('ayah-of-day-time').props.children).toBe('07:00');
    await fireEvent.press(screen.getByTestId('ayah-of-day-time-later'));
    expect(useAyahOfDay.getState().time).toBe('07:15');
    await fireEvent.press(screen.getByTestId('ayah-of-day-time-earlier'));
    await fireEvent.press(screen.getByTestId('ayah-of-day-time-earlier'));
    expect(useAyahOfDay.getState().time).toBe('06:45');
    // The prayer choice is kept for when the person switches back.
    await fireEvent.press(screen.getByTestId('ayah-of-day-when-prayer'));
    expect(screen.getByTestId('ayah-of-day-prayer-Fajr')).toBeTruthy();
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS, enabled: false });
  });

  it('Ayah of the day offers three sources, and says so when nothing is saved yet', async () => {
    const { useAyahOfDay, AYAH_OF_DAY_DEFAULTS } = require('../../reminders/ayahOfDay');
    const { useUserHighlights } = require('../../reader/userHighlights');
    useUserHighlights.setState({ ayahs: [] });
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS, enabled: true });
    await render(<ReminderSettingsPanel />);
    expect(screen.getByTestId('ayah-of-day-source-reading').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByTestId('ayah-of-day-source-any'));
    expect(useAyahOfDay.getState().source).toBe('any');
    expect(screen.queryByTestId('ayah-of-day-source-empty')).toBeNull();
    await fireEvent.press(screen.getByTestId('ayah-of-day-source-saved'));
    expect(useAyahOfDay.getState().source).toBe('saved');
    expect(screen.getByText(copy.ayahOfDaySourceSavedEmpty)).toBeTruthy();
    await act(async () => useUserHighlights.setState({ ayahs: ['2:255'] }));
    expect(screen.queryByTestId('ayah-of-day-source-empty')).toBeNull();
    useUserHighlights.setState({ ayahs: [] });
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS, enabled: false });
  });
});
