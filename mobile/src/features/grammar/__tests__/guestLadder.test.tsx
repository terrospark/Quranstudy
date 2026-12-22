import { renderHook } from '@testing-library/react-native';
import { useAuth } from '../../../state/auth';
import { useLearner } from '../../../state/learner';
import { useLadder } from '../ladder/useLadder';
import { GUEST, useAdoptGuest, useRoute, useRouteLearnerId } from '../routeStore';

const mockActive: { id: string | null } = { id: null };
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => mockActive.id }));

const place = { visit: 3, at: 4, picks: {} };

beforeEach(() => {
  mockActive.id = null;
  useLearner.setState({ learnerId: null });
  useRoute.setState({ done: {}, climbs: {}, places: {} });
  useAuth.setState({ state: 'out' });
});

describe('the ladder without an account (ADR 0029)', () => {
  it('keeps a guest on the ladder of this phone, even with a Learner left over from before', async () => {
    useLearner.setState({ learnerId: 'L9' });
    const { result } = await renderHook(() => useRouteLearnerId());
    expect(result.current).toBe(GUEST);
  });

  it('is nobody\'s before the stored session has been read', async () => {
    useAuth.setState({ state: 'unknown' });
    const { result } = await renderHook(() => useRouteLearnerId());
    expect(result.current).toBeNull();
  });

  it('hands the guest\'s steps to the Learner who signs in, once', async () => {
    useRoute.getState().markDone(GUEST, 'b1-01', 1000);
    useRoute.getState().keepPlace(GUEST, 'b1-02', place);
    useAuth.setState({ state: 'in' });
    mockActive.id = 'L1';
    await renderHook(() => useAdoptGuest());
    const s = useRoute.getState();
    expect(s.done).toEqual({ L1: ['b1-01'] });
    expect(s.climbs).toEqual({ L1: { 'b1-01': { at: 1000, n: 0 } } });
    expect(s.places).toEqual({ L1: { 'b1-02': place } });
  });

  it('does so as soon as the Learn tab reads the ladder', async () => {
    useRoute.getState().markDone(GUEST, 'b1-01', 1000);
    useAuth.setState({ state: 'in' });
    mockActive.id = 'L1';
    const { result } = await renderHook(() => useLadder());
    expect(result.current.done).toEqual(['b1-01']);
    expect(useRoute.getState().done).toEqual({ L1: ['b1-01'] });
  });

  it('leaves the guest\'s steps alone while nobody is signed in or no Learner is known', async () => {
    useRoute.getState().markDone(GUEST, 'b1-01', 1000);
    mockActive.id = 'L1';
    await renderHook(() => useAdoptGuest());
    useAuth.setState({ state: 'in' });
    mockActive.id = null;
    await renderHook(() => useAdoptGuest());
    expect(useRoute.getState().done).toEqual({ [GUEST]: ['b1-01'] });
  });

  it('never overwrites what the Learner already has', () => {
    useRoute.setState({
      done: { L1: ['b1-01', 'g-01'], [GUEST]: ['b1-01', 'g-01', 'b1-02'] },
      climbs: {
        L1: { 'b1-01': { at: 5, n: 3 } },
        [GUEST]: { 'b1-01': { at: 9, n: 0 }, 'g-01': { at: 9, n: 0 }, 'b1-02': { at: 9, n: 0 } },
      },
      places: {},
    });
    useRoute.getState().adoptGuest('L1');
    const s = useRoute.getState();
    expect(s.done.L1).toEqual(['b1-01', 'g-01', 'b1-02']);
    // g-01 was skipped by the Learner ("I can read Arabic"), so it does not start coming back.
    expect(s.climbs.L1).toEqual({ 'b1-01': { at: 5, n: 3 }, 'b1-02': { at: 9, n: 0 } });
  });
});
