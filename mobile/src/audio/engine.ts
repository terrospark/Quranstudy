export interface EngineStatus {
  positionMs: number;
  playing: boolean;
  didJustFinish: boolean;
  error: string | null;
}

export interface AudioEngine {
  load(url: string): Promise<void>;
  play(): void;
  pause(): void;
  seekTo(ms: number): Promise<void>;
  /** Playback speed (1 is normal). Throws where the platform cannot change it. */
  setRate(rate: number): void;
  onStatus(cb: (s: EngineStatus) => void): () => void;
  release(): void;
}

const STATUS_INTERVAL_MS = 100;
let modeSet = false;

/** The only code that touches expo-audio. */
export function createExpoEngine(): AudioEngine {
  // Loaded lazily so unit tests that inject a fake engine never import the native module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const audio = require('expo-audio') as typeof import('expo-audio');
  if (!modeSet) {
    modeSet = true;
    void audio
      .setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false })
      .catch(() => {
        modeSet = false;
      });
  }
  const player = audio.createAudioPlayer(null, { updateInterval: STATUS_INTERVAL_MS });
  return {
    async load(url) {
      // Pause before replacing, otherwise the previous source can replay.
      player.pause();
      player.replace({ uri: url });
    },
    play: () => player.play(),
    pause: () => player.pause(),
    seekTo: (ms) => player.seekTo(ms / 1000),
    setRate: (rate) => player.setPlaybackRate(rate),
    onStatus(cb) {
      const sub = player.addListener('playbackStatusUpdate', (s) =>
        cb({
          positionMs: Math.round(s.currentTime * 1000),
          playing: s.playing,
          didJustFinish: s.didJustFinish,
          error: s.error ?? null,
        }),
      );
      return () => sub.remove();
    },
    release: () => player.remove(),
  };
}
