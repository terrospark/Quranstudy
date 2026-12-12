import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { GrammarRouteScreen } from '../GrammarRoute';
import { GrammarVisitScreen } from '../GrammarVisitScreen';
import { ROUTE, countable, nextOnRoute, routeTally, waypointStops } from '../route';
import { useRoute } from '../routeStore';
import { STOPS, stopById, stopText } from '../stops';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../api/grammar', () => ({
  ...jest.requireActual('../../../api/grammar'),
  useGrammarCatalog: () => ({ data: { items: [] } }),
  useReviewGrammarItem: () => ({ mutate: jest.fn() }),
}));
jest.mock('../../../api/queries', () => ({
  ...jest.requireActual('../../../api/queries'),
  useActiveLearnerId: () => 'L1',
  useVerseByKey: (key: string) => ({
    data: {
      verseKey: key,
      words: [1, 2, 3, 4, 5, 6, 7].map((p) => ({ position: p, location: `${key}:${p}`, charType: 'word', translation: { text: `gloss ${p}` } })),
    },
    isError: false,
    refetch: jest.fn(),
  }),
}));
jest.mock('../../teacher/MushafAyah', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    MushafAyah: (p: { verse: { verseKey: string }; marked?: string[] }) => (
      <Text testID={`ayah-${p.verse.verseKey}`}>{(p.marked ?? []).join(',')}</Text>
    ),
    MushafWordPreview: (p: { location: string }) => <Text testID={`word-${p.location}`}>{p.location}</Text>,
  };
});
// The Visit itself is tested in visit.test.tsx; here only its "done" matters.
jest.mock('../Visit', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    Visit: (p: { onDone: () => void; doneLabel: string; onFound?: () => void }) => (
      <>
        <Pressable testID="visit-found" onPress={p.onFound} />
        <Pressable testID="visit-done" onPress={p.onDone}>
          <Text>{p.doneLabel}</Text>
        </Pressable>
      </>
    ),
  };
});

beforeEach(() => {
  useRoute.setState({ found: {} });
  jest.clearAllMocks();
});

describe('the Madinah Route data', () => {
  it('follows Book 1 in lesson order with stable, unique ids', () => {
    expect(new Set(ROUTE.map((w) => w.id)).size).toBe(ROUTE.length);
    const lessons = ROUTE.map((w) => w.lesson);
    expect(lessons).toEqual([...lessons].sort((a, b) => a - b));
    expect([...new Set(lessons)]).toEqual(Array.from({ length: 23 }, (_, i) => i + 1));
  });

  it('points only at Stops that exist, and holds no Arabic', () => {
    for (const w of ROUTE) {
      expect(waypointStops(w)).toHaveLength(w.stopIds.length);
      expect(`${w.point} ${(w.none ?? []).join(' ')}`).not.toMatch(/[؀-ۿ]/);
      if (w.kind === 'none' || w.kind === 'checkpoint') expect(w.stopIds).toHaveLength(0);
      else expect(w.stopIds.length).toBeGreaterThan(0);
    }
  });

  it('marks every route Stop as a draft, not graded', () => {
    for (const s of STOPS.filter((s) => s.room === 'route')) {
      expect({ id: s.id, graded: s.graded, items: s.itemIds }).toEqual({ id: s.id, graded: false, items: [] });
      expect(s.witness).toBeDefined();
    }
  });

  it('counts only lessons with their own example, and suggests the first not found', () => {
    const total = ROUTE.filter(countable).length;
    expect(routeTally([])).toEqual({ found: 0, total });
    expect(nextOnRoute([])?.stop.id).toBe('route-this');
    expect(routeTally(['route-this'])).toEqual({ found: 1, total });
    expect(nextOnRoute(['route-this'])?.stop.id).toBe('route-that');
    // A lesson is found only when all its Stops are.
    expect(routeTally(['route-this', 'route-that', 'route-the', 'route-he']).found).toBe(3);
    const all = ROUTE.flatMap((w) => w.stopIds);
    expect(nextOnRoute(all)).toBeNull();
    expect(routeTally(all)).toEqual({ found: total, total });
  });
});

describe('the route screen', () => {
  it('lists every lesson, open, with honest "no example" rows', async () => {
    await render(<GrammarRouteScreen />);
    for (const w of ROUTE) expect(screen.getByTestId(`route-${w.id}`)).toBeTruthy();
    expect(screen.getByText(copy.grammarRouteCredit)).toBeTruthy();
    expect(screen.getAllByTestId('route-none').length).toBeGreaterThanOrEqual(ROUTE.filter((w) => w.kind === 'none').length);
    expect(screen.getByText(copy.grammarRouteFieldBookEmpty)).toBeTruthy();
    // A later lesson is open before an earlier one is found.
    await fireEvent.press(screen.getByTestId('route-stop-b1-22-route-maryam'));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-visit?id=route-maryam&route=1');
  });

  it('lights the found words of the home ayah and keeps them in the Field Book', async () => {
    useRoute.setState({ found: { L1: ['route-that', 'route-the', 'route-this'] } });
    await render(<GrammarRouteScreen />);
    expect(screen.getByTestId('ayah-2:2').props.children).toBe('2:2:1,2:2:2');
    expect(screen.getByText(new RegExp(copy.grammarRouteHomeAyah(2, 7)))).toBeTruthy();
    expect(screen.getByTestId('route-book-route-this')).toBeTruthy();
    expect(screen.getByTestId('word-27:40:20')).toBeTruthy();
    const that = stopById('route-that')!;
    expect(
      screen.getByRole('button', { name: new RegExp(`${stopText(that, 'en').text.name}.*${copy.grammarRouteFoundMark}`) }),
    ).toBeTruthy();
  });
});

describe('a Visit opened from the route', () => {
  it('counts as found when the word is found, however the Learner leaves; never from the gallery', async () => {
    await render(<GrammarVisitScreen stopId="route-this" onRoute />);
    expect(screen.getByText(copy.grammarRouteBack)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('visit-done'));
    expect(useRoute.getState().found.L1 ?? []).toEqual([]);
    expect(router.back).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('visit-found'));
    expect(useRoute.getState().found.L1).toEqual(['route-this']);

    await render(<GrammarVisitScreen stopId="route-that" />);
    await fireEvent.press(screen.getByTestId('visit-found'));
    expect(useRoute.getState().found.L1).toEqual(['route-this']);
  });
});
