import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import Done from '../../app/done';
import { waitFor } from '../../src/test-utils/waitFor';
import { useReaderPosition } from '../../src/state/readerPosition';

jest.mock('../../src/haptics', () => ({ haptics: { success: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: () => 'l1',
  useChapters: () => ({ data: [] }),
  useMe: () => ({
    data: {
      account: null,
      learners: [
        {
          id: 'l1',
          kind: 'self',
          displayName: 'Aisha',
          ageBand: '18_plus',
          level: 'reads_fluently',
          goal: 'daily_reading',
          childMode: false,
          avatarKey: null,
        },
      ],
      consent: 'none',
      email: null,
    },
    refetch: jest.fn(),
  }),
  useDailyPortions: () => [
    {
      data: {
        settings: { unit: 'ayahs', amount: 2, reminderTime: null, timezone: 'x' },
        today: { date: 'd', amountDone: 2, completed: true },
        streak: { current: 1, longest: 1, graceAvailable: true, graceUsedOn: null },
        portion: { from: '67:1', to: '67:2', keys: ['67:1', '67:2'], total: 2, done: ['67:1', '67:2'], remaining: 0 },
        portionError: null,
      },
      refetch: jest.fn(),
    },
  ],
}));
jest.mock('../../src/api/family', () => ({ useDailyPortionHistory: () => ({ data: undefined }) }));
jest.mock('../../src/api/roots', () => ({
  useRoot: () => ({ data: undefined }),
  useRootOfTheDay: () => ({ data: undefined }),
}));
jest.mock('../../src/features/today/useTodayCards', () => ({
  useTodayCards: () => ({ stats: null, lesson: null, reviewDue: 0, refetch: () => Promise.resolve() }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const routes = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  index: () => <Text>home</Text>,
  'reader/[chapter]': () => <Text>reader</Text>,
  done: Done,
};

const stackNames = (r: { getRouterState(): unknown }) => {
  const names: string[] = [];
  const walk = (n: unknown) => {
    const node = n as { routes?: { name: string; state?: unknown }[] };
    node.routes?.forEach((x) => {
      names.push(x.name);
      if (x.state) walk(x.state);
    });
  };
  walk(r.getRouterState());
  return names;
};

it('Done today over a reader returns to that reader, without stacking a second one', async () => {
  useReaderPosition.setState({ lastReaderPath: '/reader/67?verse=2' });
  const r = await renderRouter(routes, { initialUrl: '/reader/67?verse=2' });
  await waitFor(() => expect(screen.getByText('reader')).toBeTruthy());
  await act(async () => router.push('/done'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Done today' })).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Done today' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Done today' })).toBeNull());
  const names = stackNames(r);
  expect(names.filter((n) => n.startsWith('reader'))).toHaveLength(1);
  expect(names).not.toContain('done');
});

it('Recite it from memory closes the screen', async () => {
  const r = await renderRouter({ ...routes, '(tabs)/memorize': () => <Text>memorize</Text> }, { initialUrl: '/' });
  await act(async () => router.push('/done'));
  await waitFor(() => expect(screen.getByRole('button', { name: /^Recite it from memory/ })).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: /^Recite it from memory/ }));
  await waitFor(() => expect(screen.getByText('memorize')).toBeTruthy());
  expect(stackNames(r)).not.toContain('done');
});
