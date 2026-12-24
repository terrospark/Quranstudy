import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAyahSession } from '../../../api/teacher';
import { copy } from '../../../copy';
import { useLessonProgress } from '../lessonProgress';
import { TeacherSessionScreen } from '../TeacherSessionScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
const mockVerse = jest.fn();
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: () => 'L1',
  verseByKeyQuery: (key: string) => ({ queryKey: ['verse', key], retry: false, queryFn: () => mockVerse(key) }),
}));
const mockComplete = jest.fn();
const mockAyahDone = jest.fn();
jest.mock('../../../api/teacher', () => ({
  useAyahSession: jest.fn(),
  useTeacherSession: () => ({ data: undefined, isLoading: false, isError: false }),
  useCompleteTeacherSession: () => ({ mutate: mockComplete, isPending: false }),
  useAyahDone: () => ({ mutate: mockAyahDone, isPending: false, isSuccess: false, isError: false }),
  useSlate: () => ({ mutate: jest.fn() }),
}));
const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
jest.mock('../../../navigation/router', () => ({
  router: { replace: (to: string) => mockReplace(to), dismissTo: (to: string) => mockDismissTo(to) },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), success: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: () => ({ playWord: jest.fn() }) } }));
jest.mock('../../../ui/ErrorCard', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable } = require('react-native');
  return { ErrorCard: ({ onRetry }: { onRetry: () => void }) => <Pressable testID="retry" onPress={onRetry} /> };
});
// The Mushaf glyphs need fonts and QF pages; the lesson's own steps do not.
jest.mock('../MushafAyah', () => ({ MushafAyah: () => null }));
jest.mock('../ReadBack', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable } = require('react-native');
  return { ReadBack: ({ onDone }: { onDone: (r: { slips: number }) => void }) => <Pressable testID="read-back" onPress={() => onDone({ slips: 0 })} /> };
});

const GLOSSES = ['first', 'second', 'third', 'fourth'];
const VERSE = {
  verseKey: '112:1',
  words: GLOSSES.map((text, i) => ({ location: `112:1:${i + 1}`, position: i + 1, charType: 'word', textUthmani: `w${i + 1}`, translation: { text } })),
};
const ref = (n: number) => ({ verseKey: '112:1', location: `112:1:${n}` });
const SESSION = {
  target: { nodeId: 'n1', example: null },
  beats: {
    encounter: { ayahs: [] },
    drills: [
      { id: 'd1', kind: 'meaning_in_context', ...ref(1), distractors: [ref(3), ref(4)] },
      { id: 'd2', kind: 'meaning_in_context', ...ref(2), distractors: [ref(3), ref(4)] },
    ],
    unlockAyah: { verseKey: '112:1', chapter: 112, verse: 1 },
    impact: { corpusOccurrences: 1, unlockedAyahCount: 1 },
  },
};

const refetch = jest.fn();
const session = (over: object) =>
  (useAyahSession as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, isError: false, error: null, refetch, ...over });
const open = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <TeacherSessionScreen verseKey="112:1" />
    </QueryClientProvider>,
  );
};
const next = async () => fireEvent.press(await screen.findByText(copy.teacherNextSession));
const choose = async (gloss: string) => {
  await fireEvent.press(await screen.findByText(gloss));
  await next();
};

beforeEach(() => {
  jest.clearAllMocks();
  useLessonProgress.setState({ readBacks: {}, checkpoints: {} });
  mockVerse.mockResolvedValue(VERSE);
  session({ data: { verseKey: '112:1', session: SESSION } });
});

describe('a missed word', () => {
  it('comes back until it is known, and only the first answer is graded', async () => {
    await open();
    await next();
    await choose('third');
    expect(screen.queryByTestId('teacher-again')).toBeNull();
    await choose('second');

    expect(screen.getByTestId('teacher-again')).toBeTruthy();
    await choose('fourth');
    expect(screen.getByTestId('teacher-again')).toBeTruthy();
    await choose('first');

    expect(screen.queryByTestId('teacher-again')).toBeNull();
    for (let i = 0; i < GLOSSES.length; i++) await fireEvent.press(screen.getByTestId('malam-next-word'));
    await fireEvent.press(screen.getByTestId('start-read-back'));
    await fireEvent.press(screen.getByTestId('read-back'));
    expect(mockComplete).toHaveBeenCalledTimes(1);
    expect(mockComplete.mock.calls[0]![0]).toEqual({
      targetNodeId: 'n1',
      verseKey: '112:1',
      results: [
        { location: '112:1:1', correct: false },
        { location: '112:1:2', correct: true },
      ],
    });
    expect(mockAyahDone).toHaveBeenCalledWith('112:1');
  });

  it('is still waiting when the lesson is left and opened again', async () => {
    const first = await open();
    await next();
    await choose('third');
    await choose('second');
    await first.unmount();

    await open();
    expect(await screen.findByTestId('teacher-again')).toBeTruthy();
    await choose('first');
    expect(screen.getByTestId('malam-next-word')).toBeTruthy();
  });

  it('is not asked for when every answer was right', async () => {
    await open();
    await next();
    await choose('first');
    await choose('second');
    expect(screen.queryByTestId('teacher-again')).toBeNull();
    expect(screen.getByTestId('malam-next-word')).toBeTruthy();
  });
});

describe('a lesson that does not save', () => {
  it('sends the words again when asked to', async () => {
    mockComplete.mockImplementationOnce((_body, { onError }: { onError: () => void }) => onError());
    await open();
    await next();
    await choose('first');
    await choose('second');
    for (let i = 0; i < GLOSSES.length; i++) await fireEvent.press(screen.getByTestId('malam-next-word'));
    await fireEvent.press(screen.getByTestId('start-read-back'));
    await fireEvent.press(screen.getByTestId('read-back'));
    expect(mockComplete).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('retry'));
    expect(mockComplete).toHaveBeenCalledTimes(2);
    expect(mockComplete.mock.calls[1]![0]).toEqual(mockComplete.mock.calls[0]![0]);
  });
});

describe('a lesson that does not load', () => {
  it('says so and tries again, and never looks finished', async () => {
    session({ isError: true, error: new Error('offline') });
    await open();
    expect(screen.getByTestId('teacher-session-failed')).toBeTruthy();
    expect(screen.queryByText(copy.stageDone)).toBeNull();
    await fireEvent.press(screen.getByTestId('retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(mockAyahDone).not.toHaveBeenCalled();
  });

  it('asks again only for the ayah when that is what failed', async () => {
    mockVerse.mockRejectedValueOnce(new Error('offline'));
    await open();
    await fireEvent.press(await screen.findByTestId('retry'));
    expect(refetch).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText(copy.teacherNextSession)).toBeTruthy());
  });
});

describe('leaving an ayah lesson', () => {
  it('goes to the page the ayah lights up, not to the Learn tab', async () => {
    await open();
    await fireEvent.press(await screen.findByLabelText(copy.cancel));
    expect(mockDismissTo).toHaveBeenCalledWith('/practice/fatihah');
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
