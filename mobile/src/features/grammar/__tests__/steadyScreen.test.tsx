import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { useLearner } from '../../../state/learner';
import { useRoute } from '../routeStore';
import { DAY_MS, dayOf, dueRungs, steadySet, type SteadyItem } from '../steady';
import { SteadyScreen } from '../SteadyScreen';

const mockActive: { id: string | null } = { id: 'L1' };
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));
jest.mock('../shuffle', () => ({ ...jest.requireActual('../shuffle'), newVisit: () => 0 }));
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

const dueNow = () => steadySet(dueRungs(useRoute.getState().climbs.L1, NOW), dayOf(NOW), 0);
const nextButton = (q: SteadyItem) => (q.task ? 'put-next' : 'drill-next');

/** Touches the first tile not yet laid that carries `part`. */
async function lay(part: string) {
  const tile = screen
    .getAllByTestId(/^put-tile-/)
    .find((t) => t.props.accessibilityLabel.split(', ')[0] === part && !t.props.accessibilityState.disabled);
  await fireEvent.press(tile!);
}

/** Answers one item right, after a wrong first touch when `miss` is set. */
async function answer(q: SteadyItem, miss = false) {
  if (q.task) {
    expect(screen.getByTestId(`put-${q.task.id}`)).toBeTruthy();
    if (miss) await lay(q.task.parts.find((p) => p !== q.task.parts[0])!);
    for (const part of q.task.parts) await lay(part);
    return;
  }
  expect(screen.getByTestId(`drill-${q.drill.id}`)).toBeTruthy();
  if (miss) await fireEvent.press(screen.getByTestId(`drill-option-${(q.drill.answer + 1) % q.drill.options.length}`));
  await fireEvent.press(screen.getByTestId(`drill-option-${q.drill.answer}`));
}

/** Answers everything; `miss` names the rungs whose first try is a wrong one. */
async function answerAll(miss: readonly string[] = []) {
  const items = dueNow();
  for (const q of items) {
    await answer(q, miss.includes(q.rungId));
    await fireEvent.press(screen.getByTestId(nextButton(q)));
  }
  return items;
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

  it('asks ten questions from the due rungs, and a rung answered right first time waits longer', async () => {
    climbed(['b1-01', 'b1-02']);
    await render(<SteadyScreen />);
    const questions = await answerAll();
    expect(questions).toHaveLength(10);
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
    await answerAll(['b1-02']);
    expect(screen.getByText(copy.steadyDoneBody(1))).toBeTruthy();
    expect(screen.getByText(copy.steadyAgain(1))).toBeTruthy();
    const climbs = useRoute.getState().climbs.L1;
    expect(climbs['b1-01'].n).toBe(1);
    expect(climbs['b1-02']).toEqual({ at: NOW, n: 0, again: true });
    expect(dueRungs(climbs, NOW + DAY_MS)).toEqual(['b1-02']);
  });

  it('brings a missed rung back tomorrow even when it had reached the longest wait', async () => {
    useRoute.setState({ done: { L1: ['b1-01'] }, climbs: { L1: { 'b1-01': { at: NOW - 30 * DAY_MS, n: 3 } } } });
    await render(<SteadyScreen />);
    await answerAll(['b1-01']);
    expect(screen.getByText(copy.steadyAgain(1))).toBeTruthy();
    const climbs = useRoute.getState().climbs.L1;
    expect(climbs['b1-01']).toEqual({ at: NOW, n: 3, again: true });
    expect(dueRungs(climbs, NOW + DAY_MS)).toEqual(['b1-01']);
  });

  it('steadies each rung once when the last button is pressed twice before the screen redraws', async () => {
    climbed(['b1-01']);
    await render(<SteadyScreen />);
    const items = dueNow();
    for (const q of items.slice(0, -1)) {
      await answer(q);
      await fireEvent.press(screen.getByTestId(nextButton(q)));
    }
    await answer(items[items.length - 1]);
    const last = screen.getByTestId(nextButton(items[items.length - 1]));
    await act(async () => {
      fireEvent.press(last);
      fireEvent.press(last);
    });
    expect(useRoute.getState().climbs.L1['b1-01']).toEqual({ at: NOW, n: 1 });
  });

  it('waits for the saved ladder to be read before deciding nothing is due', async () => {
    climbed(['b1-01']);
    let finish: () => void = () => {};
    const has = jest.spyOn(useRoute.persist, 'hasHydrated').mockReturnValue(false);
    const on = jest.spyOn(useRoute.persist, 'onFinishHydration').mockImplementation((fn) => {
      finish = () => fn(useRoute.getState());
      return () => {};
    });
    await render(<SteadyScreen />);
    expect(screen.queryByText(copy.steadyNothing)).toBeNull();
    expect(screen.queryByTestId('drill-next')).toBeNull();
    await act(async () => finish());
    const [first] = dueNow();
    expect(screen.getByTestId(first.task ? `put-${first.task.id}` : `drill-${first.drill.id}`)).toBeTruthy();
    has.mockRestore();
    on.mockRestore();
  });

  it('records nothing and does not crash when no Learner is known', async () => {
    mockActive.id = null;
    await render(<SteadyScreen />);
    expect(screen.getByText(copy.steadyNothing)).toBeTruthy();
  });

  it('writes nothing until the last question is answered', async () => {
    climbed(['b1-01']);
    await render(<SteadyScreen />);
    const [first] = dueNow();
    await answer(first);
    expect(useRoute.getState().climbs.L1['b1-01']).toEqual({ at: twoDaysAgo, n: 0 });
  });
});
