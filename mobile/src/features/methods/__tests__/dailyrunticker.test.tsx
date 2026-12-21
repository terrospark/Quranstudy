import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useDailyPortion, useMarkDone } from '../../../api/queries';
import type { DailyPortionSlice, DailyPortionState } from '../../../api/types';
import { copy } from '../../../copy';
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

const ticker = (keys: string[], ready = true) => wrap(<DailyRunTicker learnerId="L1" keys={keys} ready={ready} />);

describe('DailyRunTicker', () => {
  it('sends only the unticked ayat of the slice, once', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({
      data: state(slice(['78:1', '78:2', '78:3'], ['78:1'])),
    });
    const view = await render(ticker(['78:1', '78:2']));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        verseKeys: ['78:2'],
        way: 'memorize',
      }),
    );
    await view.rerender(ticker(['78:1', '78:2']));
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when the run is already ticked in the slice', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({
      data: state(slice(['78:1', '78:2'], ['78:1', '78:2'])),
    });
    await render(ticker(['78:1', '78:2']));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('waits for the saved test', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: state(slice(['78:1', '78:2'])) });
    const view = await render(ticker(['78:1', '78:2'], false));
    await act(async () => {});
    expect(mutateAsync).not.toHaveBeenCalled();
    await view.rerender(ticker(['78:1', '78:2'], true));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ verseKeys: ['78:1', '78:2'], way: 'memorize' }));
  });

  it('waits for today’s portion to load, then sends', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: undefined });
    const view = await render(ticker(['78:1']));
    await act(async () => {});
    expect(mutateAsync).not.toHaveBeenCalled();
    (useDailyPortion as jest.Mock).mockReturnValue({ data: state(slice(['78:1'])) });
    await view.rerender(ticker(['78:1']));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ verseKeys: ['78:1'], way: 'memorize' }));
  });

  it('credits a weekday-plan run that sits in today’s slice', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({
      data: state(slice(['78:1', '78:2', '78:3', '78:4'])),
    });
    await render(ticker(['78:2', '78:3']));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ verseKeys: ['78:2', '78:3'], way: 'memorize' }));
  });

  it('a run outside today’s slice sends nothing and says nothing', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({
      data: state(slice(['77:48', '77:49', '77:50'])),
    });
    await render(ticker(['78:1', '78:2']));
    await act(async () => {});
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(screen.queryByText(copy.memorizeRunOutsidePortion)).toBeNull();
    expect(screen.queryByText(copy.memorizeRunNotCounted)).toBeNull();
  });

  it('sends nothing when there is no memorize slice today', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: state(null) });
    await render(ticker(['78:1']));
    await act(async () => {});
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('credits once when the saved status flips twice', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: state(slice(['78:1', '78:2'])) });
    const view = await render(ticker(['78:1'], false));
    await view.rerender(ticker(['78:1'], true));
    await view.rerender(ticker(['78:1'], false));
    await view.rerender(ticker(['78:1'], true));
    await act(async () => {});
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });
});
