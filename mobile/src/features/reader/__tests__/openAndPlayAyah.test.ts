import { router } from 'expo-router';
import type { AyahAudio } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { openAyah, openAyahWords, openWord, playFromAyah, playOrToggleAyah } from '../ayahActions';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const ayahs = [{ verseKey: '2:1' }, { verseKey: '2:2' }] as unknown as AyahAudio[];
const playChapter = jest.fn(() => Promise.resolve());
const toggle = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  usePlayer.setState({ chapter: null, verseKey: null, playing: false, playChapter, toggle });
});

describe('opening', () => {
  it('opens the ayah sheet, its words and a word by their keys', () => {
    openAyah('2:255');
    openAyahWords('2:255');
    openWord('2:255:3');
    expect((router.push as jest.Mock).mock.calls.map((c) => c[0])).toEqual([
      '/reader/ayah?key=2:255',
      '/reader/ayah-words?key=2:255',
      '/reader/word?loc=2:255:3',
    ]);
  });
});

describe('playOrToggleAyah', () => {
  it('starts the surah at the ayah when the recitation is elsewhere', () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:1', playing: true });
    expect(playOrToggleAyah(2, ayahs, '2:2', { range: 'ayah' })).toBe(true);
    expect(playChapter).toHaveBeenCalledWith(2, ayahs, '2:2', { range: 'ayah' });
    expect(toggle).not.toHaveBeenCalled();
  });

  it('pauses or resumes when the recitation is already on that ayah', () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:2', playing: true });
    expect(playOrToggleAyah(2, ayahs, '2:2')).toBe(true);
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(playChapter).not.toHaveBeenCalled();
  });

  it('resumes the ayah it is on even before the audio list has loaded', () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:2', playing: false });
    expect(playOrToggleAyah(2, undefined, '2:2')).toBe(true);
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it('does nothing when there is no audio to start', () => {
    expect(playOrToggleAyah(2, undefined, '2:2')).toBe(false);
    expect(playChapter).not.toHaveBeenCalled();
    expect(toggle).not.toHaveBeenCalled();
  });

  it('treats the same ayah number in another surah as a different ayah', () => {
    usePlayer.setState({ chapter: 3, verseKey: '2:2', playing: true });
    playOrToggleAyah(2, ayahs, '2:2');
    expect(playChapter).toHaveBeenCalledTimes(1);
    expect(toggle).not.toHaveBeenCalled();
  });
});

describe('playFromAyah', () => {
  it('restarts at the ayah even when the recitation is already on it', () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:2', playing: true });
    expect(playFromAyah(2, ayahs, '2:2')).toBe(true);
    expect(playChapter).toHaveBeenCalledWith(2, ayahs, '2:2', undefined);
    expect(toggle).not.toHaveBeenCalled();
  });

  it('does nothing without audio', () => {
    expect(playFromAyah(2, undefined, '2:2')).toBe(false);
    expect(playChapter).not.toHaveBeenCalled();
  });
});
