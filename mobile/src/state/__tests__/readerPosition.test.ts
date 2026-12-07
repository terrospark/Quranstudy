import { useReaderPosition, mergeReaderPosition } from '../readerPosition';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('reader position persistence', () => {
  it('hydrates valid per-layout paths and keeps the legacy path', () => {
    const state = useReaderPosition.getState();
    const merged = mergeReaderPosition({
      lastReaderPath: '/reader/2?verse=255',
      lastReaderPaths: {
        wordByWord: '/reader/1?verse=5',
        mushaf: '/reader/2?page=42&print=madani',
        invalid: '/reader/3',
      },
    }, state);

    expect(merged.lastReaderPath).toBe('/reader/2?verse=255');
    expect(merged.lastReaderPaths).toEqual({
      wordByWord: '/reader/1?verse=5',
      mushaf: '/reader/2?page=42&print=madani',
    });
  });

  it('drops a path saved for Free roam, which is no longer a layout, and keeps the last place', () => {
    const merged = mergeReaderPosition({
      lastReaderPath: '/reader/18?verse=60',
      lastReaderPaths: { freeroam: '/reader/18?verse=60', mushaf: '/reader/2?page=42' },
    }, useReaderPosition.getState());
    expect(merged.lastReaderPath).toBe('/reader/18?verse=60');
    expect(merged.lastReaderPaths).toEqual({ mushaf: '/reader/2?page=42' });
  });

  it('supports existing persisted data containing only the legacy path', () => {
    const merged = mergeReaderPosition({ lastReaderPath: '/reader/2?verse=9' }, useReaderPosition.getState());
    expect(merged.lastReaderPath).toBe('/reader/2?verse=9');
    expect(merged.lastReaderPaths).toEqual({});
  });
});
