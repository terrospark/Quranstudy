import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useDailyPortion, useMarkDone } from '../../../api/queries';
import type { DailyPortionSlice, DailyPortionState } from '../../../api/types';
import { DailyRunTicker } from '../DailyRun';

jest.mock('../../../api/queries', () => ({
  useDailyPortion: jest.fn(),
  useMarkDone: jest.fn(),
}));
jest.mock('../../../navigation/router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

const slice = (keys: string[], done: string[] = []): DailyPortionSlice => ({
  from: keys[0],
  to: keys[keys.length - 1],
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});

const state = (memorize: DailyPortionSlice | null) =>
  ({
    settings: null,
    today: { completed: false },
    portion: null,
    memorize,
    portionError: null,
  }) as unknown as DailyPortionState;

const wrap = (node: ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {node}
  </QueryClientProvider>
);

let mutateAsync: jest.Mock;
beforeEach(() => {
  mutateAsync = jest.fn().mockResolvedValue(undefined);
  (useMarkDone as jest.Mock).mockReturnValue({ mutateAsync });
});

describe('DailyRunTicker', () => {
  it('sends only the unticked ayat of the slice, once', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({
      data: state(slice(['78:1', '78:2', '78:3'], ['78:1'])),
    });
    const view = await render(wrap(<DailyRunTicker learnerId="L1" keys={['78:1', '78:2']} />));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        verseKeys: ['78:2'],
        way: 'memorize',
      }),
    );
    await view.rerender(wrap(<DailyRunTicker learnerId="L1" keys={['78:1', '78:2']} />));
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when the run is already ticked in the slice', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({
      data: state(slice(['78:1', '78:2'], ['78:1', '78:2'])),
    });
    await render(wrap(<DailyRunTicker learnerId="L1" keys={['78:1', '78:2']} />));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('a run the cached slice does not know (stale cache) is still sent, and the server decides', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({
      data: state(slice(['77:48', '77:49', '77:50'])),
    });
    await render(wrap(<DailyRunTicker learnerId="L1" keys={['78:1', '78:2']} />));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        verseKeys: ['78:1', '78:2'],
        way: 'memorize',
      }),
    );
  });

  it('waits for the daily portion before sending', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: undefined });
    const view = await render(wrap(<DailyRunTicker learnerId="L1" keys={['78:1']} />));
    expect(mutateAsync).not.toHaveBeenCalled();
    (useDailyPortion as jest.Mock).mockReturnValue({
      data: state(slice(['78:1'])),
    });
    await view.rerender(wrap(<DailyRunTicker learnerId="L1" keys={['78:1']} />));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        verseKeys: ['78:1'],
        way: 'memorize',
      }),
    );
  });
});
