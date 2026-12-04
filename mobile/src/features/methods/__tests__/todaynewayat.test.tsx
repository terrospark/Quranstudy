import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { localDate } from '../../../api/dates';
import { useChapters } from '../../../api/queries';
import { copy } from '../../../copy';
import { inMvp } from '../../mvp';
import { portionKey, useMethodProgress } from '../methodProgress';
import { planDate } from '../planDate';
import { TodayNewAyat } from '../TodayNewAyat';
import { weekdayOf, type WeekdayPlan } from '../weekdayPlan';
import { useWeekdayPlan } from '../weekdayPlanStore';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn() }));
jest.mock('../../mvp', () => ({ inMvp: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const today = localDate();
const plan: WeekdayPlan = {
  chapter: 67,
  from: 1,
  to: 9,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  perDay: 3,
  startOn: today,
  method: 'kuttab',
};
const rest = plan.weekdays.filter((d) => d !== weekdayOf(today));

beforeEach(() => {
  jest.clearAllMocks();
  (inMvp as jest.Mock).mockReturnValue(true);
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 67, nameSimple: 'Al-Mulk' }] });
  useWeekdayPlan.setState({ byLearner: {} });
  useMethodProgress.setState({ byLearner: {} });
});

const name = (t: string, s?: string) => (s ? `${t}, ${s}` : t);

describe("today's new ayat", () => {
  it('without a plan offers to learn new ayat or make a plan', async () => {
    await render(<TodayNewAyat learnerId="l1" />);
    await fireEvent.press(screen.getByRole('button', { name: copy.methodsTitle }));
    expect(router.push).toHaveBeenLastCalledWith('/memorize/method');
    await fireEvent.press(screen.getByRole('button', { name: copy.planMake }));
    expect(router.push).toHaveBeenLastCalledWith('/memorize/plan');
  });

  it('on a plan day shows the portion and how many days are left', async () => {
    useWeekdayPlan.getState().setPlan('l1', plan);
    await render(<TodayNewAyat learnerId="l1" />);
    expect(screen.getByRole('button', { name: name(copy.planPortion('Al-Mulk', 1, 3), copy.planPortionsLeft(3)) })).toBeTruthy();
  });

  it('Start opens the method route with the portion', async () => {
    useWeekdayPlan.getState().setPlan('l1', plan);
    useWeekdayPlan.getState().finishPortion('l1', 0);
    useWeekdayPlan.setState((s) => ({ byLearner: { l1: { ...s.byLearner.l1!, lastFinishedOn: '2000-01-01' } } }));
    await render(<TodayNewAyat learnerId="l1" />);
    await fireEvent.press(screen.getByRole('button', { name: name(copy.planPortion('Al-Mulk', 4, 6), copy.planPortionsLeft(2)) }));
    expect(router.push).toHaveBeenLastCalledWith('/memorize/method?chapter=67&from=4&to=6&method=kuttab&portion=1');
  });

  it('shows resume text when a portion is in progress', async () => {
    useWeekdayPlan.getState().setPlan('l1', plan);
    useMethodProgress.getState().setCount('l1', 'kuttab', portionKey(['67:1', '67:2', '67:3']), 2, 1);
    await render(<TodayNewAyat learnerId="l1" />);
    expect(screen.getByRole('button', { name: name(copy.planPortion('Al-Mulk', 1, 3), copy.methodResume) })).toBeTruthy();
  });

  it('keeps a portion within the method size even if the plan asks for more', async () => {
    useWeekdayPlan.getState().setPlan('l1', { ...plan, to: 20, perDay: 10, method: 'threeByThree' });
    useMethodProgress.getState().setCount('l1', 'threeByThree', portionKey(['67:1', '67:2', '67:3']), 2, 1);
    await render(<TodayNewAyat learnerId="l1" />);
    // Three ayat (the method's size), not ten; the saved resume point is for those three.
    await fireEvent.press(screen.getByRole('button', { name: name(copy.planPortion('Al-Mulk', 1, 3), copy.methodResume) }));
    expect(router.push).toHaveBeenLastCalledWith('/memorize/method?chapter=67&from=1&to=3&method=threeByThree&portion=0');
  });

  it('ignores progress saved for another portion or method', async () => {
    useWeekdayPlan.getState().setPlan('l1', plan);
    useMethodProgress.getState().setCount('l1', 'counter', portionKey(['67:1', '67:2', '67:3']), 2, 1);
    await render(<TodayNewAyat learnerId="l1" />);
    expect(screen.queryByText(copy.methodResume)).toBeNull();
  });

  it('on a rest day says so, with the next day in words rather than YYYY-MM-DD', async () => {
    useWeekdayPlan.getState().setPlan('l1', { ...plan, weekdays: rest });
    await render(<TodayNewAyat learnerId="l1" />);
    expect(screen.getByText(copy.planRestDay)).toBeTruthy();
    expect(screen.queryByText(/\d{4}-\d{2}-\d{2}/)).toBeNull();
    expect(screen.getByText(/^Next new ayat: [A-Za-z]/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: new RegExp(copy.planPortion('Al-Mulk', 1, 3)) })).toBeNull();
  });

  it("when today's portion is finished says so and offers no next portion", async () => {
    useWeekdayPlan.getState().setPlan('l1', plan);
    useWeekdayPlan.getState().finishPortion('l1', 0);
    await render(<TodayNewAyat learnerId="l1" />);
    expect(screen.getByText(copy.methodDone)).toBeTruthy();
    expect(screen.queryByText(new RegExp(copy.planPortion('Al-Mulk', 4, 6)))).toBeNull();
  });

  it('when the plan is finished says so and offers a new plan', async () => {
    useWeekdayPlan.getState().setPlan('l1', { ...plan, to: 3 });
    useWeekdayPlan.getState().finishPortion('l1', 0);
    useWeekdayPlan.setState((s) => ({ byLearner: { l1: { ...s.byLearner.l1!, lastFinishedOn: '2000-01-01' } } }));
    await render(<TodayNewAyat learnerId="l1" />);
    expect(screen.getByText(copy.planFinished)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.planMake }));
    expect(router.push).toHaveBeenLastCalledWith('/memorize/plan');
  });

  it('with ayat left but no day ahead offers only the plan editor', async () => {
    useWeekdayPlan.getState().setPlan('l1', { ...plan, weekdays: [] });
    await render(<TodayNewAyat learnerId="l1" />);
    expect(screen.getByRole('button', { name: copy.planTitle })).toBeTruthy();
    expect(screen.queryByText(copy.planFinished)).toBeNull();
    expect(screen.queryByText(copy.planRestDay)).toBeNull();
  });

  it('says nothing until saved plans and progress have loaded', async () => {
    const spy = jest.spyOn(useWeekdayPlan.persist, 'hasHydrated').mockReturnValue(false);
    let finish: () => void = () => {};
    jest.spyOn(useWeekdayPlan.persist, 'onFinishHydration').mockImplementation((fn) => {
      finish = () => fn(useWeekdayPlan.getState());
      return () => {};
    });
    await render(<TodayNewAyat learnerId="l1" />);
    expect(screen.queryByRole('button', { name: copy.methodsTitle })).toBeNull();
    spy.mockReturnValue(true);
    await act(async () => finish());
    expect(screen.getByRole('button', { name: copy.methodsTitle })).toBeTruthy();
    jest.restoreAllMocks();
  });

  it('renders nothing behind the flag or without a learner', async () => {
    (inMvp as jest.Mock).mockImplementation((f: string) => f !== 'memorizationMethods');
    await render(<TodayNewAyat learnerId="l1" />);
    expect(screen.queryByRole('button', { name: copy.methodsTitle })).toBeNull();
    (inMvp as jest.Mock).mockReturnValue(true);
    await render(<TodayNewAyat learnerId={null} />);
    expect(screen.queryByRole('button', { name: copy.methodsTitle })).toBeNull();
  });
});

describe('planDate', () => {
  it('writes the day in words in the given language, without drifting a day', () => {
    const text = planDate('2026-12-07', 'en');
    expect(text).toMatch(/Monday/);
    expect(text).toMatch(/December/);
    expect(text).toMatch(/\b7\b/);
    expect(text).not.toMatch(/\d{4}/);
  });
  it('falls back to English for an unknown language', () => {
    expect(planDate('2026-12-07', 'not a locale')).toContain('December');
  });
});
