import { fireEvent, render, screen } from '@testing-library/react-native';
import { ReminderSettingsPanel } from '../ReminderSettings';
import { useReminderSettings, type ReminderRowModel } from '../../reminders/useReminderSettings';

jest.mock('../../reminders/useReminderSettings');

const mocked = useReminderSettings as jest.MockedFunction<typeof useReminderSettings>;

const OPTIONS = [
  { value: 'Fajr:15', label: '15 min after Fajr' },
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
    expect(screen.queryByText('15 min after Fajr')).toBeNull();
    await unmount();

    mocked.mockReturnValue(model({ rows: [row('portion', { enabled: true }), row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getAllByText('15 min after Fajr')).toHaveLength(1);
  });

  it('shows the earlier/later buttons for a set time and calls them', async () => {
    const portion = row('portion', { enabled: true, whenValue: 'time', time: '07:00' });
    mocked.mockReturnValue(model({ rows: [portion, row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getByText('07:00')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('15 minutes later'));
    expect(portion.later).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText('15 minutes earlier'));
    expect(portion.earlier).toHaveBeenCalledTimes(1);
  });

  it('has no time stepper for a prayer anchor', async () => {
    mocked.mockReturnValue(model({ rows: [row('portion', { enabled: true }), row('review')] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.queryByLabelText('15 minutes later')).toBeNull();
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

  it('shows only the sign-in line for a guest', async () => {
    mocked.mockReturnValue(model({ available: 'guest', rows: [] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getByText('Sign in to get Daily Portion reminders')).toBeTruthy();
    expect(screen.queryByLabelText('Daily Portion reminder')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('shows a loading state, with no controls, while loading', async () => {
    mocked.mockReturnValue(model({ available: 'loading', rows: [] }));
    await render(<ReminderSettingsPanel />);
    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByText('Sign in to get Daily Portion reminders')).toBeNull();
  });
});
