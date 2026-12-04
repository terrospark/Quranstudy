import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { useReminderSettings, type ReminderRowModel } from '../../reminders/useReminderSettings';
import { ReminderSettingsSwift } from '../swift/ReminderSettingsSwift';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => null, useMe: () => ({ data: undefined }) }));
jest.mock('../../../api/reading', () => ({ useReadingStats: () => ({ data: undefined }) }));
jest.mock('../../reminders/useReminderSettings', () => ({ useReminderSettings: jest.fn() }));

const OPTIONS = [
  { value: 'Fajr:15', label: '15 min after Fajr' },
  { value: 'time', label: 'At a set time' },
];

const makeRow = (kind: 'portion' | 'review', patch: Partial<ReminderRowModel> = {}): ReminderRowModel => ({
  kind,
  label: kind === 'portion' ? 'Daily Portion reminder' : 'Review reminder',
  enabled: false,
  toggle: jest.fn().mockResolvedValue(undefined),
  whenOptions: OPTIONS,
  whenValue: 'Fajr:15',
  setWhen: jest.fn(),
  time: null,
  earlier: jest.fn(),
  later: jest.fn(),
  ...patch,
});

const model = (patch: Partial<ReturnType<typeof useReminderSettings>> = {}, rows = [makeRow('portion'), makeRow('review')]) => {
  const value = {
    available: 'ready' as const,
    permissionOff: false,
    rows,
    openSystemSettings: jest.fn(),
    ...patch,
  };
  (useReminderSettings as jest.Mock).mockReturnValue(value);
  return value;
};

describe('ReminderSettingsSwift', () => {
  it('toggles a reminder on through its labelled switch', async () => {
    const m = model();
    await render(<ReminderSettingsSwift />);
    expect(screen.getByText(copy.settingsReminders)).toBeTruthy();
    await fireEvent(screen.getByLabelText('Daily Portion reminder'), 'valueChange', true);
    expect(m.rows[0].toggle).toHaveBeenCalledWith(true);
    expect(m.rows[1].toggle).not.toHaveBeenCalled();
  });

  it('hides the options while off and shows them while on', async () => {
    model();
    const { unmount } = await render(<ReminderSettingsSwift />);
    expect(screen.queryByTestId('swiftui-picker')).toBeNull();
    expect(screen.queryByLabelText(copy.reminderLater)).toBeNull();
    await unmount();

    model({}, [makeRow('portion', { enabled: true }), makeRow('review')]);
    await render(<ReminderSettingsSwift />);
    expect(screen.getAllByTestId('swiftui-picker')).toHaveLength(1);
    expect(within(screen.getByTestId('swiftui-picker')).getByLabelText('15 min after Fajr')).toBeTruthy();
  });

  it('chooses when through the picker', async () => {
    const m = model({}, [makeRow('portion', { enabled: true }), makeRow('review')]);
    await render(<ReminderSettingsSwift />);
    await fireEvent.press(within(screen.getByTestId('swiftui-picker')).getByLabelText('At a set time'));
    expect(m.rows[0].setWhen).toHaveBeenCalledWith('time');
  });

  it('shows the set time with earlier and later buttons', async () => {
    const m = model({}, [makeRow('portion', { enabled: true, whenValue: 'time', time: '07:30' }), makeRow('review')]);
    await render(<ReminderSettingsSwift />);
    expect(screen.getByText('07:30')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(`Daily Portion reminder, ${copy.reminderLater}`));
    expect(m.rows[0].later).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText(`Daily Portion reminder, ${copy.reminderEarlier}`));
    expect(m.rows[0].earlier).toHaveBeenCalledTimes(1);
  });

  it('shows the "off by default" hint only while the switch is off', async () => {
    model();
    const { unmount } = await render(<ReminderSettingsSwift />);
    expect(screen.getAllByText(copy.reminderHint)).toHaveLength(2);
    await unmount();
    model({}, [makeRow('portion', { enabled: true }), makeRow('review')]);
    await render(<ReminderSettingsSwift />);
    expect(screen.getAllByText(copy.reminderHint)).toHaveLength(1);
  });

  it('labels the loading state with the reminder-neutral key', async () => {
    model({ available: 'loading', rows: [] });
    await render(<ReminderSettingsSwift />);
    expect(screen.getByLabelText(copy.readLoading)).toBeTruthy();
  });

  it('shows no time buttons for a prayer anchor', async () => {
    model({}, [makeRow('portion', { enabled: true }), makeRow('review')]);
    await render(<ReminderSettingsSwift />);
    expect(screen.queryByLabelText(copy.reminderLater)).toBeNull();
    expect(screen.queryByLabelText(copy.reminderEarlier)).toBeNull();
  });

  it('explains denied permission and opens system settings', async () => {
    const m = model({ permissionOff: true });
    await render(<ReminderSettingsSwift />);
    expect(screen.getByText(copy.reminderPermissionOff)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(copy.reminderOpenSettings));
    expect(m.openSystemSettings).toHaveBeenCalledTimes(1);
  });

  it('omits the permission note when permission is fine', async () => {
    model();
    await render(<ReminderSettingsSwift />);
    expect(screen.queryByText(copy.reminderPermissionOff)).toBeNull();
    expect(screen.queryByLabelText(copy.reminderOpenSettings)).toBeNull();
  });

  it('shows a guest only the sign-in line', async () => {
    model({ available: 'guest', rows: [] });
    await render(<ReminderSettingsSwift />);
    expect(screen.getByText(copy.reminderGuest)).toBeTruthy();
    expect(screen.queryByLabelText('Daily Portion reminder')).toBeNull();
    expect(screen.queryByTestId('swiftui-picker')).toBeNull();
  });

  it('shows a loading state with no controls while the learner is unknown', async () => {
    model({ available: 'loading', rows: [] });
    await render(<ReminderSettingsSwift />);
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByText(copy.reminderGuest)).toBeNull();
    expect(screen.queryByLabelText('Daily Portion reminder')).toBeNull();
    expect(screen.queryByLabelText(copy.reminderOpenSettings)).toBeNull();
  });
});
