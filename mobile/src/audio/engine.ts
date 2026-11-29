export interface EngineStatus {
  positionMs: number;
  /** How long the loaded ayah is; absent when the platform does not say. */
  durationMs?: number;
  playing: boolean;
  didJustFinish: boolean;
  error: string | null;
  /** True while the source loads or buffers; `playing` is not a decision by anyone then. */
  busy?: boolean;
}

/** What the lock screen (and Control Centre) shows for the recitation. */
export interface LockScreenMeta {
  title: string;
  artist: string;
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
  /** Makes this player the lock screen's, with play and pause only; later calls update the text. */
  showOnLockScreen(meta: LockScreenMeta): void;
  /** Removes this player's controls and text from the lock screen. */
  hideFromLockScreen(): void;
}

export const STATUS_INTERVAL_MS = 100;
let modeSet = false;

/** The only code that touches expo-audio. */
export function createExpoEngine(): AudioEngine {
  // Loaded lazily so unit tests that inject a fake engine never import the native module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const audio = require('expo-audio') as typeof import('expo-audio');
  if (!modeSet) {
    modeSet = true;
    void audio
      // doNotMix: the lock-screen controls only attach to a player that owns the audio session.
      .setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' })
      .catch(() => {
        modeSet = false;
      });
  }
  const player = audio.createAudioPlayer(null, { updateInterval: STATUS_INTERVAL_MS });
  let onLockScreen = false;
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
          durationMs: Number.isFinite(s.duration) ? Math.round(s.duration * 1000) : undefined,
          playing: s.playing,
          didJustFinish: s.didJustFinish,
          error: s.error ?? null,
          busy: !s.isLoaded || s.isBuffering,
        }),
      );
      return () => sub.remove();
    },
    release: () => player.remove(),
    showOnLockScreen(meta) {
      if (onLockScreen) {
        player.updateLockScreenMetadata(meta);
        return;
      }
      onLockScreen = true;
      player.setActiveForLockScreen(true, meta, { showSeekForward: false, showSeekBackward: false });
    },
    hideFromLockScreen() {
      if (!onLockScreen) return;
      onLockScreen = false;
      player.clearLockScreenControls();
    },
  };
}
