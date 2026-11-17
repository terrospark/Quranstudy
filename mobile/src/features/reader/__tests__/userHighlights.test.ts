import { toggleIn, useUserHighlights } from '../userHighlights';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('toggleIn', () => {
  it('adds a missing key and removes a present one without mutating', () => {
    const a = ['1:1:1'];
    expect(toggleIn(a, '1:1:2')).toEqual(['1:1:1', '1:1:2']);
    expect(toggleIn(a, '1:1:1')).toEqual([]);
    expect(a).toEqual(['1:1:1']);
  });
});

describe('useUserHighlights', () => {
  beforeEach(() => useUserHighlights.setState({ words: [], ayahs: [] }));

  it('toggles words and ayahs independently', () => {
    const s = useUserHighlights.getState();
    s.toggleWord('2:255:3');
    s.toggleAyah('2:255');
    expect(useUserHighlights.getState().words).toEqual(['2:255:3']);
    expect(useUserHighlights.getState().ayahs).toEqual(['2:255']);
    useUserHighlights.getState().toggleWord('2:255:3');
    expect(useUserHighlights.getState().words).toEqual([]);
  });

  it('ignores malformed saved data', () => {
    const merged = useUserHighlights.persist.getOptions().merge!({ words: 'x', ayahs: [1, '1:1'] }, useUserHighlights.getState());
    expect((merged as { words: string[] }).words).toEqual([]);
    expect((merged as { ayahs: string[] }).ayahs).toEqual(['1:1']);
  });
});
