import { fireEvent, render, screen } from '@testing-library/react-native';
import { useLearner } from '../../../state/learner';
import { lessonPages, pageId } from '../pages';
import { practiceFor } from '../practice';
import { RouteChapterScreen } from '../RouteChapter';
import { useRoute } from '../routeStore';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('../shuffle', () => ({ ...jest.requireActual('../shuffle'), newVisit: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../api/queries', () => ({ ...jest.requireActual('../../../api/queries'), useActiveLearnerId: () => 'L1', useVerseByKey: () => ({ data: undefined, isError: false, refetch: jest.fn() }) }));

/**
 * b1-10.3 was the fill "____ كِتَابٌ. (I have a book)" before Level 1 was rewritten. It is now
 * "Change ذَهَبْتَ إِلَى الْمَسْجِدِ: say it about yourself", under the same id. An answer kept from
 * before the update must not stand as the answer to a question the Learner has never seen.
 */
describe('a rung left halfway before the update, whose question changed under the same id', () => {
  const old = (picks: Record<string, boolean>) => ({ visit: 0, at: 9, picks });

  beforeEach(() => {
    useLearner.setState({ learnerId: null });
    useRoute.setState({ done: {}, climbs: {}, places: {} });
  });

  it('is really another question now', () => {
    expect(practiceFor('b1-10').find((d) => d.id === 'b1-10.3')!.prompt).toContain('say it about yourself');
  });

  it('does not count the new question as answered on the last page', async () => {
    const own = Object.fromEntries(practiceFor('b1-10').map((d) => [d.id, true]));
    useRoute.setState({ places: { L1: { 'b1-10': old(own) } } });
    await render(<RouteChapterScreen waypointId="b1-10" />);
    const last = lessonPages('b1-10').findIndex((p) => p.kind === 'finish');
    await fireEvent.press(screen.getByTestId(`bead-${last}`));
    expect(screen.queryByTestId('finish-untried')).not.toBeNull();
  });

  it('does not bring the new question back as one that was missed', async () => {
    useRoute.setState({ places: { L1: { 'b1-10': old({ 'b1-10.3': false }) } } });
    await render(<RouteChapterScreen waypointId="b1-10" />);
    const base = lessonPages('b1-10');
    const close = base.findIndex((p) => ['story', 'note'].includes(p.kind));
    await fireEvent.press(screen.getByTestId(`bead-${close}`));
    // With nothing missed, this bead is the page that follows the questions.
    expect(screen.queryByTestId(`lesson-page-${pageId(base[close])}`)).not.toBeNull();
  });
});
