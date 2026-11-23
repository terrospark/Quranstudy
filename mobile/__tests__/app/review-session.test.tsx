import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import Review from '../../app/review';
import { localDate } from '../../src/api/dates';
import { useActiveLearnerId, useDailyPortion } from '../../src/api/queries';
import { ReviewSession } from '../../src/features/review/ReviewSession';
import { useDailySession } from '../../src/state/dailySession';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../src/api/queries', () => ({ useActiveLearnerId: jest.fn(), useDailyPortion: jest.fn() }));
jest.mock('../../src/ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
// The session itself is tested elsewhere; here it only reports how it was left.
jest.mock('../../src/features/review/ReviewSession', () => ({ ReviewSession: jest.fn(() => null) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const session = ReviewSession as unknown as jest.Mock;
type Props = { learnerId: string | null; onExit: () => void; onFinish?: () => void; banner?: ReactNode };
const props = () => session.mock.calls.at(-1)?.[0] as Props;
const TODAY = localDate();
const states = () => useDailySession.getState().sessionFor('l1', TODAY)!.steps.map((s) => s.state);

beforeEach(() => {
  jest.clearAllMocks();
  useDailySession.setState({ byLearner: {} });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useDailyPortion as jest.Mock).mockReturnValue({ data: { today: { completed: false }, portion: null } });
});

describe('review inside the daily session', () => {
  beforeEach(() => useDailySession.getState().start('l1', TODAY, ['read', 'review', 'reflect']));
  const toReview = () => useDailySession.getState().complete('l1', 'read');

  it('finishing the review summary completes the step and moves on', async () => {
    toReview();
    await render(<Review />);
    props().onFinish!();
    expect(states()).toEqual(['done', 'done', 'todo']);
    expect(router.push).toHaveBeenCalledWith('/session/reflect');
  });

  it('closing a review early leaves the step to do', async () => {
    toReview();
    await render(<Review />);
    props().onExit();
    expect(states()).toEqual(['done', 'todo', 'todo']);
    expect(router.back).toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('shows the session bar in the review banner, with Skip', async () => {
    toReview();
    await render(<Review />);
    await render(<>{props().banner}</>);
    expect(screen.getByText('Step 2 of 3 · Review')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(states()).toEqual(['done', 'skipped', 'todo']);
    expect(router.push).toHaveBeenCalledWith('/session/reflect');
  });
});

describe('review outside a session', () => {
  it('behaves as before: no banner, finishing just leaves', async () => {
    await render(<Review />);
    expect(props().banner).toBeFalsy();
    props().onFinish?.();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('a session from another day does not take over the review', async () => {
    useDailySession.getState().start('l1', '2000-01-01', ['review']);
    await render(<Review />);
    expect(props().banner).toBeFalsy();
  });

  it('a session on another step does not take over the review', async () => {
    useDailySession.getState().start('l1', TODAY, ['read', 'review']);
    await render(<Review />);
    expect(props().banner).toBeFalsy();
  });
});

