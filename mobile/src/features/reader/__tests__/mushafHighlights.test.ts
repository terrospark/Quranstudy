import { useMushafHighlights } from '../mushafHighlights';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(() => {
  useMushafHighlights.setState({ colour: 'gold', words: {}, ayahs: {} });
});

describe('Mushaf highlighter', () => {
  it('paints a range with the current colour and erases part of it', () => {
    useMushafHighlights.getState().paint(['2:1:1', '2:1:2']);
    expect(useMushafHighlights.getState().words).toEqual({ '2:1:1': 'gold', '2:1:2': 'gold' });

    useMushafHighlights.getState().erase(['2:1:1']);
    expect(useMushafHighlights.getState().words).toEqual({ '2:1:2': 'gold' });
  });

  it('uses the colour passed to a single paint call', () => {
    useMushafHighlights.getState().paint(['2:1:1'], 'rose');
    expect(useMushafHighlights.getState().words['2:1:1']).toBe('rose');
  });

  it('toggles an ayah mark on and off', () => {
    useMushafHighlights.getState().toggleAyah('2:1');
    expect(useMushafHighlights.getState().ayahs).toEqual({ '2:1': 'gold' });

    useMushafHighlights.getState().toggleAyah('2:1');
    expect(useMushafHighlights.getState().ayahs).toEqual({});
  });

  it('recolours an already marked ayah when a new colour is selected or recolourChapter runs', () => {
    const store = useMushafHighlights.getState();
    store.toggleAyah('2:1');
    store.paint(['2:1:3', '3:1:1']);
    expect(useMushafHighlights.getState().ayahs['2:1']).toBe('gold');

    store.setColour('emerald');
    store.toggleAyah('2:1');
    expect(useMushafHighlights.getState().ayahs['2:1']).toBe('emerald');

    store.recolourChapter(2, 'rose');
    expect(useMushafHighlights.getState().colour).toBe('rose');
    expect(useMushafHighlights.getState().ayahs['2:1']).toBe('rose');
    expect(useMushafHighlights.getState().words['2:1:3']).toBe('rose');
    expect(useMushafHighlights.getState().words['3:1:1']).toBe('gold');
  });

  it('clears every mark', () => {
    const store = useMushafHighlights.getState();
    store.paint(['2:1:1']);
    store.toggleAyah('2:1');
    store.clear();
    expect(useMushafHighlights.getState().words).toEqual({});
    expect(useMushafHighlights.getState().ayahs).toEqual({});
  });
});
