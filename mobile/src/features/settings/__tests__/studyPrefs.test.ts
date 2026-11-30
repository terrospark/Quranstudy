import { DEFAULT_STUDY, sessionFromOption, useStudyPrefs, withSessionLength } from '../studyPrefs';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(() => useStudyPrefs.setState({ ...DEFAULT_STUDY }));

it('leaves practice paths alone while the learner asks each time', () => {
  expect(withSessionLength('/practice/length?mode=review')).toBe('/practice/length?mode=review');
});

it('skips the length sheet once a length is saved, keeping mode and range', () => {
  useStudyPrefs.getState().setSessionLength(20);
  expect(withSessionLength('/practice/length?mode=meaning&chapter=18&from=1&to=10')).toBe(
    '/practice/quiz?mode=meaning&count=20&chapter=18&from=1&to=10',
  );
  expect(withSessionLength('/practice/length?mode=review', 10)).toBe('/practice/quiz?mode=review&count=10');
  expect(withSessionLength('/practice/words')).toBe('/practice/words');
});

it('rejects values it does not know', () => {
  const s = useStudyPrefs.getState();
  s.setSessionLength(15 as never);
  s.setReadTab('pages' as never);
  expect(useStudyPrefs.getState()).toEqual(expect.objectContaining({ sessionLength: 'ask', readTab: 'surah' }));
  expect(sessionFromOption('10')).toBe(10);
  expect(sessionFromOption('nope')).toBe('ask');
});
