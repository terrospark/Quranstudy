const mockPlayer = { pause: jest.fn(), replace: jest.fn(), seekTo: jest.fn(() => Promise.resolve()), play: jest.fn() };
const mockAudio = {
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn(() => mockPlayer),
  preload: jest.fn(() => Promise.resolve()),
  clearAllPreloadedSources: jest.fn(() => Promise.resolve()),
};
jest.mock('expo-audio', () => mockAudio);

type Speak = typeof import('../speak');
let speak: Speak['speak'];
let warm: Speak['warm'];
let stopSpeaking: Speak['stopSpeaking'];

beforeEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  ({ speak, warm, stopSpeaking } = require('../speak') as Speak);
});

describe('lesson voice', () => {
  it('loads a line ahead of the tap, once', () => {
    warm(7);
    warm(7);
    warm(8);
    expect(mockAudio.preload.mock.calls).toEqual([[7], [8]]);
  });

  it('plays a new line by swapping it into the one player', () => {
    speak(1);
    expect(mockAudio.createAudioPlayer).toHaveBeenCalledWith(1);
    speak(2);
    expect(mockAudio.createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(mockPlayer.replace).toHaveBeenCalledWith(2);
    expect(mockPlayer.play).toHaveBeenCalledTimes(2);
  });

  it('plays the same line again from the start without loading it again', () => {
    speak(1);
    speak(1);
    expect(mockPlayer.replace).not.toHaveBeenCalled();
    expect(mockPlayer.seekTo).toHaveBeenCalledWith(0);
    expect(mockPlayer.play).toHaveBeenCalledTimes(2);
  });

  it('lets go of loaded lines when the lesson closes, and loads them again next time', () => {
    warm(7);
    stopSpeaking(true);
    expect(mockAudio.clearAllPreloadedSources).toHaveBeenCalledTimes(1);
    warm(7);
    expect(mockAudio.preload).toHaveBeenCalledTimes(2);
  });

  it('never throws when loading ahead fails', () => {
    mockAudio.preload.mockImplementationOnce(() => {
      throw new Error('no audio');
    });
    expect(() => warm(3)).not.toThrow();
  });
});
