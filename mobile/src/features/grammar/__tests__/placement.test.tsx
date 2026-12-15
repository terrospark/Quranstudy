import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { useLearner } from '../../../state/learner';
import { PLACEMENT_SPAN, placedAt, placementOver, placementQuestions, rungsBelow } from '../placement';
import { PlacementScreen } from '../PlacementScreen';
import { PRACTICE } from '../practice';
import { ROUTE, waypointById } from '../route';
import { useRoute } from '../routeStore';

const mockActive: { id: string | null } = { id: 'L1' };
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => mockActive.id }));

const QS = placementQuestions();
const order = ROUTE.map((w) => w.id);

beforeEach(() => {
  jest.clearAllMocks();
  mockActive.id = 'L1';
  useLearner.setState({ learnerId: null });
  useRoute.setState({ done: {}, climbs: {} });
});

describe('placement questions', () => {
  it('asks one question for every three teaching rungs, climbing the ladder', () => {
    const teaching = ROUTE.filter((w) => !w.review);
    expect(QS).toHaveLength(Math.ceil(teaching.length / PLACEMENT_SPAN));
    expect(QS[0].startId).toBe(order[0]);
    const starts = QS.map((q) => order.indexOf(q.startId));
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    for (const q of QS) {
      expect(order.indexOf(q.rungId)).toBeGreaterThanOrEqual(order.indexOf(q.startId));
      expect(waypointById(q.rungId)?.review).toBeFalsy();
      expect(PRACTICE[q.rungId]).toContain(q.drill);
    }
  });

  it('places at the group of the second miss, and takes one miss as a slip', () => {
    expect(placedAt([])).toBeNull();
    expect(placedAt([false])).toBeNull();
    expect(placedAt([true, false, true, false])).toBe(QS[3].startId);
    expect(placedAt([true, true, false, true, false, false])).toBe(QS[4].startId);
    expect(placedAt(QS.map(() => true))).toBeNull();
    expect(placedAt(QS.map((_, i) => i !== 2))).toBeNull();
  });

  it('places at the first of two misses in a row: nothing above it was shown to be known', () => {
    expect(placedAt([false, false])).toBe(QS[0].startId);
    expect(placedAt([true, true, false, false])).toBe(QS[2].startId);
    expect(rungsBelow(placedAt([false, false]), [])).toEqual([]);
  });

  it('places at the last group when the only miss is the last question', () => {
    const last = QS.length - 1;
    expect(placedAt(QS.map((_, i) => i !== last))).toBe(QS[last].startId);
    // Not yet at the end: a single miss is still only a slip.
    expect(placedAt(QS.slice(0, -1).map((_, i) => i !== last - 1))).toBeNull();
  });

  it('is over at two misses or when every question is answered', () => {
    expect(placementOver([], 5)).toBe(false);
    expect(placementOver([false, true], 5)).toBe(false);
    expect(placementOver([false, true, false], 5)).toBe(true);
    expect(placementOver([true, true, true, true, true], 5)).toBe(true);
  });

  it('lists the rungs below a step that are not yet done', () => {
    expect(rungsBelow(order[0], [])).toEqual([]);
    expect(rungsBelow(order[3], [order[1]])).toEqual([order[0], order[2]]);
    expect(rungsBelow(null, [])).toEqual(order);
    expect(rungsBelow('nope', [])).toEqual([]);
  });
});

/** Answers question `i`; a miss picks a wrong option first, as the screen only moves on once right. */
async function answer(i: number, right: boolean) {
  const { drill } = QS[i];
  expect(screen.getByTestId(`drill-${drill.id}`)).toBeTruthy();
  if (!right) await fireEvent.press(screen.getByTestId(`drill-option-${(drill.answer + 1) % drill.options.length}`));
  await fireEvent.press(screen.getByTestId(`drill-option-${drill.answer}`));
  await fireEvent.press(screen.getByTestId('drill-next'));
}

describe('the Find your step screen', () => {
  it('explains itself first and asks nothing until begun', async () => {
    await render(<PlacementScreen />);
    expect(screen.getByText(copy.placeIntro)).toBeTruthy();
    expect(screen.queryByTestId(`drill-${QS[0].drill.id}`)).toBeNull();
    await fireEvent.press(screen.getByTestId('placement-begin'));
    expect(screen.getByTestId(`drill-${QS[0].drill.id}`)).toBeTruthy();
  });

  it('stops at the second miss, names the step, and marks the rungs below only when asked', async () => {
    await render(<PlacementScreen />);
    await fireEvent.press(screen.getByTestId('placement-begin'));
    await answer(0, true);
    await answer(1, true);
    await answer(2, false);
    await answer(3, true);
    await answer(4, false);
    const rung = waypointById(QS[4].startId)!;
    expect(screen.getByTestId('placement-rung')).toHaveTextContent(new RegExp(rung.point.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    const below = order.slice(0, order.indexOf(rung.id));
    expect(screen.getByText(copy.placeBelow(below.length))).toBeTruthy();
    expect(useRoute.getState().done.L1).toBeUndefined();
    await fireEvent.press(screen.getByTestId('placement-accept'));
    expect(useRoute.getState().done.L1).toEqual(below);
    // Skipped rungs are not sent for Steadying.
    expect(useRoute.getState().climbs.L1).toBeUndefined();
    expect(router.back).toHaveBeenCalled();
  });

  it('leaves the ladder untouched when the Learner declines', async () => {
    await render(<PlacementScreen />);
    await fireEvent.press(screen.getByTestId('placement-begin'));
    await answer(0, true);
    await answer(1, false);
    await answer(2, false);
    await fireEvent.press(screen.getByTestId('placement-keep'));
    expect(useRoute.getState().done.L1).toBeUndefined();
    expect(router.back).toHaveBeenCalled();
  });

  it('sends a Learner who misses the first two questions to the first step, marking nothing', async () => {
    await render(<PlacementScreen />);
    await fireEvent.press(screen.getByTestId('placement-begin'));
    await answer(0, false);
    await answer(1, false);
    expect(screen.getByTestId('placement-rung')).toHaveTextContent(new RegExp(waypointById(order[0])!.point.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    expect(screen.getByText(copy.placeFirst)).toBeTruthy();
    expect(screen.queryByTestId('placement-accept')).toBeNull();
    expect(useRoute.getState().done.L1).toBeUndefined();
  });

  it('counts a question as missed when a wrong pick came first, however fast the right one follows', async () => {
    await render(<PlacementScreen />);
    await fireEvent.press(screen.getByTestId('placement-begin'));
    for (const i of [0, 1]) {
      const { drill } = QS[i];
      const wrong = screen.getByTestId(`drill-option-${(drill.answer + 1) % drill.options.length}`);
      const right = screen.getByTestId(`drill-option-${drill.answer}`);
      // Both presses land before the screen redraws.
      await act(async () => {
        fireEvent.press(wrong);
        fireEvent.press(right);
      });
      if (!screen.queryByTestId('drill-next')) await fireEvent.press(screen.getByTestId(`drill-option-${drill.answer}`));
      await fireEvent.press(screen.getByTestId('drill-next'));
    }
    expect(screen.getByTestId('placement-result')).toBeTruthy();
  });

  it('offers to mark everything when every question is answered right', async () => {
    useRoute.setState({ done: { L1: [order[0]] }, climbs: {} });
    await render(<PlacementScreen />);
    await fireEvent.press(screen.getByTestId('placement-begin'));
    for (let i = 0; i < QS.length; i++) await answer(i, true);
    expect(screen.getByText(copy.placeTop)).toBeTruthy();
    expect(screen.getByText(copy.placeTopBody(order.length - 1))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('placement-accept'));
    expect(useRoute.getState().done.L1).toEqual(order);
  });

  it('offers no marking when no Learner is known', async () => {
    mockActive.id = null;
    await render(<PlacementScreen />);
    await fireEvent.press(screen.getByTestId('placement-begin'));
    await answer(0, false);
    await answer(1, false);
    expect(screen.queryByTestId('placement-accept')).toBeNull();
  });
});
