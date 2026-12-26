import { act, renderHook } from '@testing-library/react-native';
import { useAdhkar } from '../../../state/adhkar';
import { useChildPhone } from '../../../state/childPhone';
import { rescheduleAdhkarOfDay, useAdhkarOfDay } from '../adhkarOfDay';
import { doneToday, useAdhkarOfDaySync } from '../useAdhkarOfDaySync';

jest.mock('../adhkarOfDay', () => {
  const actual = jest.requireActual('../adhkarOfDay');
  return { ...actual, rescheduleAdhkarOfDay: jest.fn(() => Promise.resolve()) };
});
jest.mock('../../../state/childPhone', () => ({ useChildPhone: jest.fn(() => 'no') }));
jest.mock('../../prayer/location', () => ({ useCurrentPrayerLocation: jest.fn(() => null) }));

const reschedule = rescheduleAdhkarOfDay as jest.Mock;
const child = useChildPhone as jest.Mock;

beforeEach(() => {
  reschedule.mockClear();
  child.mockReturnValue('no');
  useAdhkarOfDay.setState({ enabled: false, hydrated: true, seed: 7 });
  useAdhkar.setState({ progress: {} });
});

describe('useAdhkarOfDaySync', () => {
  it('takes the planned notifications away while it is off (the default)', async () => {
    await renderHook(() => useAdhkarOfDaySync());
    expect(reschedule).toHaveBeenCalledWith(null);
  });

  it('plans one a day at most once switched on', async () => {
    await renderHook(() => useAdhkarOfDaySync());
    await act(async () => useAdhkarOfDay.setState({ enabled: true }));
    const plan = reschedule.mock.calls.at(-1)![0];
    expect(Array.isArray(plan)).toBe(true);
    expect(plan.length).toBeLessThanOrEqual(7);
    const dates = plan.map((p: { date: string }) => p.date);
    expect(new Set(dates).size).toBe(dates.length);
  });

  it('never plans on a younger child\'s phone', async () => {
    child.mockReturnValue('younger');
    useAdhkarOfDay.setState({ enabled: true });
    await renderHook(() => useAdhkarOfDaySync());
    expect(reschedule).toHaveBeenCalledWith(null);
    expect(reschedule.mock.calls.every(([p]) => p === null)).toBe(true);
  });

  it('plans for a teenager who switched it on', async () => {
    child.mockReturnValue('teen');
    useAdhkarOfDay.setState({ enabled: true });
    await renderHook(() => useAdhkarOfDaySync());
    expect(Array.isArray(reschedule.mock.calls.at(-1)![0])).toBe(true);
  });

  it("keeps what is planned on a child's phone until the age is known", async () => {
    child.mockReturnValue('unknown');
    useAdhkarOfDay.setState({ enabled: true });
    await renderHook(() => useAdhkarOfDaySync());
    expect(reschedule).not.toHaveBeenCalled();
  });

  it('waits for saved choices before touching the schedule', async () => {
    useAdhkarOfDay.setState({ enabled: true, hydrated: false });
    await renderHook(() => useAdhkarOfDaySync());
    expect(reschedule).not.toHaveBeenCalled();
  });
});

describe('doneToday', () => {
  it('is empty when nothing has been said', () => {
    expect(doneToday({}, new Date(2026, 11, 19, 9))).toBe('');
  });
});
