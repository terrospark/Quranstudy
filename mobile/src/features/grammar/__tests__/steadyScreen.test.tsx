import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { useLearner } from '../../../state/learner';
import { useRoute } from '../routeStore';
import { DAY_MS, dayOf, dueRungs, steadyQuestions } from '../steady';
import { SteadyScreen } from '../SteadyScreen';

const mockActive: { id: string | null } = { id: 'L1' };
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => mockActive.id }));

const NOW = Date.UTC(2026, 11, 15, 9);
const twoDaysAgo = NOW - 2 * DAY_MS;

function climbed(ids: readonly string[]) {
  useRoute.setState({
    done: { L1: [...ids] },
    climbs: { L1: Object.fromEntries(ids.map((id) => [id, { at: twoDaysAgo, n: 0 }])) },
  });
}

/** Answers every question; `miss` names the rungs whose first pick is a wrong one. */
async function answerAll(ids: readonly string[], miss: readonly string[] = []) {
  const questions = steadyQuestions(dueRungs(useRoute.getState().climbs.L1, NOW), dayOf(NOW));
  for (const q of questions) {
    expect(screen.getByTestId(`drill-${q.drill.id}`)).toBeTruthy();
    if (miss.includes(q.rungId)) {
      await fireEvent.press(screen.getByTestId(`drill-option-${(q.drill.answer + 1) % q.drill.options.length}`));
    }
    await fireEvent.press(screen.getByTestId(`drill-option-${q.drill.answer}`));
    await fireEvent.press(screen.getByTestId('drill-next'));
  }
  return questions;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW });
  mockActive.id = 'L1';
  useLearner.setState({ learnerId: null });
  useRoute.setState({ done: {}, climbs: {} });
});
afterEach(() => jest.useRealTimers());

describe('the Steadying screen', () => {
  it('says so when nothing is due, and leads back to the ladder', async () => {
    await render(<SteadyScreen />);
    expect(screen.getByText(copy.steadyNothing)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('steady-back'));
    expect(router.back).toHaveBeenCalled();
  });

  it('asks five questions from the due rungs, and a rung answered right first time waits longer', async () => {
    climbed(['b1-01', 'b1-02']);
    await render(<SteadyScreen />);
    const questions = await answerAll(['b1-01', 'b1-02']);
    expect(questions).toHaveLength(5);
    expect(screen.getByTestId('steady-done')).toBeTruthy();
    expect(screen.getByText(copy.steadyDoneBody(2))).toBeTruthy();
    const climbs = useRoute.getState().climbs.L1;
    expect(climbs['b1-01']).toEqual({ at: NOW, n: 1 });
    expect(climbs['b1-02']).toEqual({ at: NOW, n: 1 });
    expect(dueRungs(climbs, NOW + DAY_MS)).toEqual([]);
  });

  it('brings a rung with a missed question back tomorrow, without a red mark or a score', async () => {
    climbed(['b1-01', 'b1-02']);
    await render(<SteadyScreen />);
    await answerAll(['b1-01', 'b1-02'], ['b1-02']);
    expect(screen.getByText(copy.steadyDoneBody(1))).toBeTruthy();
    expect(screen.getByText(copy.steadyAgain(1))).toBeTruthy();
    const climbs = useRoute.getState().climbs.L1;
    expect(climbs['b1-01'].n).toBe(1);
    expect(climbs['b1-02']).toEqual({ at: NOW, n: 0 });
    expect(dueRungs(climbs, NOW + DAY_MS)).toEqual(['b1-02']);
  });

  it('records nothing and does not crash when no Learner is known', async () => {
    mockActive.id = null;
    await render(<SteadyScreen />);
    expect(screen.getByText(copy.steadyNothing)).toBeTruthy();
  });

  it('writes nothing until the last question is answered', async () => {
    climbed(['b1-01']);
    await render(<SteadyScreen />);
    const [first] = steadyQuestions(dueRungs(useRoute.getState().climbs.L1, NOW), dayOf(NOW));
    await fireEvent.press(screen.getByTestId(`drill-option-${first.drill.answer}`));
    expect(useRoute.getState().climbs.L1['b1-01']).toEqual({ at: twoDaysAgo, n: 0 });
  });
});
