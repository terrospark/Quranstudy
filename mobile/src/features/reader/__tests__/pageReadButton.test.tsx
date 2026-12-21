import { fireEvent, render, screen } from '@testing-library/react-native';
import { useDailyPortion, useMarkDone } from '../../../api/queries';
import type { DailyPortionSlice, DailyPortionState } from '../../../api/types';
import { copy } from '../../../copy';
import { PageReadButton } from '../PageReadButton';

jest.mock('../../../api/queries', () => ({ useDailyPortion: jest.fn(), useMarkDone: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { tick: jest.fn(), select: jest.fn() } }));

const slice = (keys: string[], done: string[] = []): DailyPortionSlice => ({
  from: keys[0],
  to: keys[keys.length - 1],
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});
const state = (portion: DailyPortionSlice | null, unit: 'ayahs' | 'pages' | 'juz' = 'pages'): DailyPortionState => ({
  settings: { unit, amount: 1, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, reminderTime: null, timezone: 'UTC', includeAdhkar: false },
  today: { date: '2026-12-20', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 0, longest: 0, graceAvailable: false } as DailyPortionState['streak'],
  portion,
  memorize: null,
  portionError: null,
});

const mutate = jest.fn();
const given = (data: DailyPortionState | undefined) => (useDailyPortion as jest.Mock).mockReturnValue({ data });
beforeEach(() => {
  jest.clearAllMocks();
  (useMarkDone as jest.Mock).mockReturnValue({ mutate });
});

describe('PageReadButton', () => {
  it('ticks only the unticked slice ayat of the page, in one request', async () => {
    given(state(slice(['2:1', '2:2', '2:3'], ['2:1'])));
    await render(<PageReadButton pageKeys={['1:7', '2:1', '2:2', '2:3']} learnerId="l1" />);
    await fireEvent.press(screen.getByRole('button', { name: copy.markPageRead }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({ verseKeys: ['2:2', '2:3'] });
  });

  it('shows a quiet done state, not pressable, once the page is ticked', async () => {
    given(state(slice(['2:1', '2:2'], ['2:1', '2:2'])));
    await render(<PageReadButton pageKeys={['2:1', '2:2']} learnerId="l1" />);
    const done = screen.getByRole('button', { name: copy.pageRead });
    expect(done.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(done);
    expect(mutate).not.toHaveBeenCalled();
  });

  it.each([
    ['a page outside the slice', state(slice(['2:1'])), ['9:1']],
    ['the ayahs unit', state(slice(['2:1']), 'ayahs'), ['2:1']],
    ['no daily portion', state(null), ['2:1']],
    ['a guest (no data)', undefined, ['2:1']],
  ])('renders nothing for %s', async (_name, data, keys) => {
    given(data);
    await render(<PageReadButton pageKeys={keys} learnerId={null} />);
    expect(screen.queryByTestId('page-read-button')).toBeNull();
  });
});
