import { act, fireEvent, screen } from '@testing-library/react-native';
import { Slot, Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import SessionSummary from '../../app/session/summary';
import { localDate } from '../../src/api/dates';
import { copy } from '../../src/copy';
import { goNext } from '../../src/features/session/navigate';
import { useStepGuard } from '../../src/features/session/useStepGuard';
import { useDailySession } from '../../src/state/dailySession';
import { waitFor } from '../../src/test-utils/waitFor';

jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: () => 'l1',
  useDailyPortion: () => ({ data: { today: { completed: false }, portion: null } }),
}));
jest.mock('../../src/ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const TODAY = localDate();

function GuardedStep() {
  useStepGuard('root');
  return <Text>guarded step</Text>;
}

const routes = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/today': () => <Text>today</Text>,
  'reader/[chapter]': () => <Text>reader</Text>,
  'reader/word': () => <Text>word sheet</Text>,
  'root/[letters]': () => <Text>root page</Text>,
  review: () => <Text>review</Text>,
  'session/root': GuardedStep,
  'session/summary': SessionSummary,
  done: () => <Text>done</Text>,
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

beforeEach(() => useDailySession.setState({ byLearner: {} }));

describe('the session leaves a clean stack', () => {
  it('Next from a reader opened on top of other screens leaves only Today under the next step', async () => {
    useDailySession.getState().start('l1', TODAY, ['read', 'review']);
    const r = await renderRouter(routes, { initialUrl: '/(tabs)/today' });
    await act(async () => router.push('/reader/67?verse=1'));
    await act(async () => router.push('/reader/word?loc=67:1:1'));
    await act(async () => router.push('/root/abc'));
    await act(async () => router.push('/reader/2?verse=3'));
    await waitFor(() => expect(screen.getByText('reader')).toBeTruthy());

    useDailySession.getState().complete('l1', 'read');
    await act(async () => goNext('l1', TODAY, { readRoute: '/reader/1', goalMet: false }));
    await waitFor(() => expect(screen.getByText('review')).toBeTruthy());

    const names = stackNames(r);
    expect(names.filter((n) => n === 'reader/[chapter]')).toHaveLength(0);
    expect(names).not.toContain('reader/word');
    expect(names).not.toContain('root/[letters]');
    expect(names.filter((n) => n === '(tabs)')).toHaveLength(1);

    await act(async () => router.back());
    await waitFor(() => expect(screen.getByText('today')).toBeTruthy());
  });

  it('finishing opens the summary over a single Today, and Done goes back to it', async () => {
    useDailySession.getState().start('l1', TODAY, ['read']);
    const r = await renderRouter(routes, { initialUrl: '/(tabs)/today' });
    await act(async () => router.push('/reader/67?verse=1'));
    useDailySession.getState().complete('l1', 'read');
    await act(async () => goNext('l1', TODAY, { readRoute: '/reader/1', goalMet: false }));
    await waitFor(() => expect(screen.getByText(copy.sessionDone)).toBeTruthy());

    await fireEvent.press(screen.getByRole('button', { name: copy.sessionDoneButton }));
    await waitFor(() => expect(screen.getByText('today')).toBeTruthy());
    const names = stackNames(r);
    expect(names.filter((n) => n === '(tabs)')).toHaveLength(1);
    expect(router.canGoBack()).toBe(false);
  });

  it('a step opened with no session goes back to the one Today', async () => {
    const r = await renderRouter(routes, { initialUrl: '/(tabs)/today' });
    await act(async () => router.push('/session/root'));
    await waitFor(() => expect(screen.getByText('today')).toBeTruthy());
    expect(stackNames(r).filter((n) => n === '(tabs)')).toHaveLength(1);
    expect(router.canGoBack()).toBe(false);
  });
});
