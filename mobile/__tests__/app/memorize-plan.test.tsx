import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import PlanScreen from '../../app/memorize/plan';
import { localDate } from '../../src/api/dates';
import { useActiveLearnerId, useChapters } from '../../src/api/queries';
import type { Chapter } from '../../src/api/types';
import { copy } from '../../src/copy';
import { addDays, weekdayOf, type WeekdayPlan } from '../../src/features/methods/weekdayPlan';
import { useWeekdayPlan } from '../../src/features/methods/weekdayPlanStore';
import { planDate } from '../../src/features/methods/planDate';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useIsFocused: () => false,
}));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useHifzSummary: jest.fn(() => ({ data: undefined })),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const chapter = (id: number, nameSimple: string, versesCount: number): Chapter => ({
  id,
  nameSimple,
  nameArabic: '',
  translatedName: '',
  versesCount,
  revelationPlace: 'makkah',
  firstPage: 1,
  bismillahPre: true,
});

const open = async () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <PlanScreen />
    </SafeAreaProvider>,
  );
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const day = (d: number) => fireEvent.press(screen.getByRole('checkbox', { name: copy.weekdayShort(d) }));
// A new plan's button says "Start this plan"; an existing one says "Save plan".
const saveButton = () => screen.getByTestId('plan-save');

beforeEach(() => {
  jest.clearAllMocks();
  useWeekdayPlan.setState({ byLearner: {} });
  (router.canGoBack as jest.Mock).mockReturnValue(true);
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue({
    data: [chapter(1, 'Al-Fatihah', 7), chapter(67, 'Al-Mulk', 30)],
    isLoading: false,
  });
});

describe('weekday plan route', () => {
  it('Save is disabled with no weekday', async () => {
    await open();
    expect(screen.getByRole('button', { name: copy.planStart })).toBeTruthy();
    expect(saveButton().props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(saveButton());
    expect(useWeekdayPlan.getState().byLearner.l1).toBeUndefined();
    await day(1);
    expect(saveButton().props.accessibilityState?.disabled).toBeFalsy();
  });

  it('the preview shows portions on the chosen days', async () => {
    await open();
    await day(1);
    await day(4);
    // Default plan: Al-Fatihah 1-7, three a day -> 1-3, 4-6, 7-7, on the next Mondays and Thursdays.
    const today = localDate();
    let d = today;
    const expected: string[] = [];
    while (expected.length < 3) {
      if ([1, 4].includes(weekdayOf(d))) expected.push(d);
      d = addDays(d, 1);
    }
    // The journey names each learning day and its ayat; the last one is the finish.
    expect(screen.getByLabelText(`${planDate(expected[0], 'en')}, ${copy.planPortion('Al-Fatihah', 1, 3)}`)).toBeTruthy();
    expect(screen.getByLabelText(`${planDate(expected[1], 'en')}, ${copy.planPortion('Al-Fatihah', 4, 6)}`)).toBeTruthy();
    expect(
      screen.getByLabelText(`${planDate(expected[2], 'en')}, ${copy.planFinish}, ${copy.planPortion('Al-Fatihah', 7, 7)}`),
    ).toBeTruthy();
    expect(screen.getByText('1–3')).toBeTruthy();
    expect(screen.getByText(copy.planLearningDays(3))).toBeTruthy();
    expect(screen.getByText(copy.planDoneBy(planDate(expected[2], 'en', { weekday: 'short', day: 'numeric', month: 'short' })))).toBeTruthy();
    // Dates are written for a person, never as raw YYYY-MM-DD.
    expect(screen.queryByText(expected[0])).toBeNull();
  });

  it('keeps To within From and the surah, and does not cross surahs', async () => {
    await open();
    await press(`${copy.planSurah}, Al-Fatihah`);
    await press('Al-Mulk');
    // From 1, To 7 by default; raising From past To drags To along, and To stops at the surah's last ayah.
    for (let i = 0; i < 40; i++) await fireEvent.press(screen.getByRole('button', { name: `${copy.increaseAmount}, ${copy.hifzTestTo}` }));
    expect(screen.getByText(copy.planPortion('Al-Mulk', 1, 30))).toBeTruthy();
    for (let i = 0; i < 40; i++) await fireEvent.press(screen.getByRole('button', { name: `${copy.increaseAmount}, ${copy.hifzTestFrom}` }));
    expect(screen.getByText(copy.planPortion('Al-Mulk', 30, 30))).toBeTruthy();
  }, 20_000); // Presses a stepper dozens of times; slow when the whole suite runs at once.

  it('saving stores the plan for the active learner', async () => {
    await open();
    await day(0);
    await day(3);
    await fireEvent.press(screen.getByRole('radio', { name: copy.methodKuttab }));
    await fireEvent.press(saveButton());
    const saved = useWeekdayPlan.getState().byLearner.l1?.plan;
    expect(saved).toEqual({
      chapter: 1,
      from: 1,
      to: 7,
      weekdays: [0, 3],
      perDay: 3,
      startOn: localDate(),
      method: 'kuttab',
    });
    expect(router.back).toHaveBeenCalled();
  });

  it('limits ayat a day to the method size, and hides it for counting', async () => {
    await open();
    await day(1);
    const more = () => screen.getByRole('button', { name: `${copy.increaseAmount}, ${copy.planPerDay}` });
    // Three by three is the default: 3 a day is its most.
    expect(more().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole('radio', { name: copy.methodKuttab }));
    await fireEvent.press(more());
    await fireEvent.press(more());
    await fireEvent.press(more());
    await fireEvent.press(saveButton());
    expect(useWeekdayPlan.getState().byLearner.l1?.plan.perDay).toBe(5);
  });

  it('saves one a day for counting and shows no ayat-a-day stepper', async () => {
    await open();
    await day(1);
    await fireEvent.press(screen.getByRole('radio', { name: copy.methodCounter }));
    expect(screen.queryByText(copy.planEachDay)).toBeNull();
    expect(screen.queryByRole('button', { name: `${copy.increaseAmount}, ${copy.planPerDay}` })).toBeNull();
    await fireEvent.press(saveButton());
    expect(useWeekdayPlan.getState().byLearner.l1?.plan).toMatchObject({ method: 'counter', perDay: 1 });
  });

  it('editing an existing plan prefills it', async () => {
    const plan: WeekdayPlan = { chapter: 67, from: 5, to: 12, weekdays: [2, 5], perDay: 1, startOn: '2026-01-01', method: 'counter' };
    useWeekdayPlan.getState().setPlan('l1', plan);
    await open();
    expect(screen.getByText(copy.planPortion('Al-Mulk', 5, 12))).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: copy.weekdayShort(2) }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('checkbox', { name: copy.weekdayShort(1) }).props.accessibilityState.checked).toBe(false);
    expect(screen.getByRole('radio', { name: copy.methodCounter }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('button', { name: copy.planSave })).toBeTruthy();
    await fireEvent.press(saveButton());
    expect(useWeekdayPlan.getState().byLearner.l1?.plan).toMatchObject({ ...plan, startOn: localDate() });
  });

  it('waits for saved plans before showing the editor, with a way out', async () => {
    const hydrated = jest.spyOn(useWeekdayPlan.persist, 'hasHydrated').mockReturnValue(false);
    try {
      await open();
      expect(screen.getByRole('progressbar')).toBeTruthy();
      expect(screen.queryByTestId('plan-save')).toBeNull();
      await press(copy.readerClose);
      expect(router.back).toHaveBeenCalled();
    } finally {
      hydrated.mockRestore();
    }
  });

  it('labels the method picker and the surah button for a screen reader', async () => {
    await open();
    expect(screen.getByRole('button', { name: `${copy.planSurah}, Al-Fatihah` })).toBeTruthy();
    expect(screen.getByLabelText(copy.planMethod)).toBeTruthy();
  });

  it('Remove clears it after confirming', async () => {
    const plan: WeekdayPlan = { chapter: 1, from: 1, to: 7, weekdays: [1], perDay: 3, startOn: '2026-01-01', method: 'kuttab' };
    useWeekdayPlan.getState().setPlan('l1', plan);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();
    await press(copy.planRemove);
    // Nothing is removed until the learner confirms.
    expect(useWeekdayPlan.getState().byLearner.l1).toBeDefined();
    expect(alert.mock.calls[0][1]).toBe(copy.planRemoveBody);
    const buttons = alert.mock.calls[0][2]!;
    await act(async () => buttons.find((b) => b.style === 'destructive')!.onPress!());
    expect(useWeekdayPlan.getState().byLearner.l1).toBeUndefined();
    expect(router.back).toHaveBeenCalled();
    alert.mockRestore();
  });

  it('offers no Remove for a new plan', async () => {
    await open();
    expect(screen.queryByRole('button', { name: copy.planRemove })).toBeNull();
  });
});
