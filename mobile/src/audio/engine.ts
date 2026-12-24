import { Platform } from 'react-native';

import { dropAhead, finishAhead, isSavingAhead, saveAhead, savedAhead } from './aheadFiles';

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
  /**
   * Gets a file this engine is about to be asked to load ready, without sound. Optional:
   * an engine without it simply loads from cold. `large` marks a whole-surah file.
   */
  preload?(url: string, opts?: { large?: boolean }): void;
  release(): void;
  /**
   * Hands the audio session back once there is nothing more to play, so other apps can carry on.
   * The next load starts afresh. Only does something for an engine that keeps its session.
   */
  letGo?(): void;
  /** Makes this player the lock screen's, with play and pause only; later calls update the text. */
  showOnLockScreen(meta: LockScreenMeta): void;
  /** Removes this player's controls and text from the lock screen. */
  hideFromLockScreen(): void;
}

export const STATUS_INTERVAL_MS = 100;
let modeSet = false;

type ExpoAudio = typeof import('expo-audio');

/** How long an ayah whose file is still arriving is waited for before it is streamed instead. */
export const AHEAD_WAIT_MS = 1000;
/** How many files may be buffering ahead at once: what plays next, and one more (the basmala). */
const MAX_WARM = 2;
/** Remote files asked to buffer ahead and not loaded by a player yet, oldest first. */
const warm: string[] = [];

function expoAudio(): ExpoAudio | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-audio') as ExpoAudio;
  } catch {
    return null;
  }
}

/** Lets go of a warmed file (Android keeps the whole file in memory until told). */
function unwarm(audio: ExpoAudio, url: string): void {
  try {
    void Promise.resolve(audio.clearPreloadedSource({ uri: url })).catch(() => undefined);
  } catch {
    // Nothing to free where the preload API is missing.
  }
}

/**
 * Gets a remote file that is about to be played ready, so loading it then is not a cold start. It
 * makes no sound and does not touch the audio session or any player. An ayah's file is saved to the
 * phone (aheadFiles): a buffered copy can be refused by the player on iOS, and the ayah then starts
 * from nothing. `large` marks a whole-surah file, too big to save on a guess: it is buffered, on iOS
 * only, because Android's preload holds the entire file in memory.
 */
export function warmAudio(url: string, opts?: { large?: boolean }): void {
  if (!/^https?:\/\//.test(url) || warm.includes(url)) return;
  // Loaded lazily, as in createExpoEngine.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Platform } = require('react-native') as typeof import('react-native');
  // Browser: expo-audio's preload downloads with fetch(), which the page's connect-src does not allow
  // for audio hosts (they come from API data), and on a slow connection it spends data on a guess.
  if (Platform.OS === 'web') return;
  if (opts?.large && Platform.OS !== 'ios') return;
  if (!opts?.large && saveAhead(url)) return;
  const audio = expoAudio();
  if (!audio || typeof audio.preload !== 'function') return;
  warm.push(url);
  while (warm.length > MAX_WARM) unwarm(audio, warm.shift() as string);
  const forget = (): void => {
    const at = warm.indexOf(url);
    if (at >= 0) warm.splice(at, 1);
  };
  try {
    void Promise.resolve(audio.preload({ uri: url })).catch(forget);
  } catch {
    forget();
  }
}

/**
 * The only code that touches expo-audio.
 *
 * `keepSession` holds the audio session from the first play until the player is released or lets go,
 * instead of giving it up after every pause or finish: on iOS a pause's release lands 100 ms later
 * and can take the session from a recording started just after it that is still loading.
 */
export function createExpoEngine(opts?: { keepSession?: boolean }): AudioEngine {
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
  const keepSession = opts?.keepSession ?? false;
  type Player = ReturnType<ExpoAudio['createAudioPlayer']>;
  const listeners = new Set<(s: EngineStatus) => void>();
  let player: Player | null = null;
  let playerSub: { remove(): void } | null = null;
  let onLockScreen = false;
  /** The warmed file this player holds now; freed when the player moves on. */
  let warmed: string | null = null;
  /** The address whose saved copy is playing, to forget the copy if it turns out unplayable. */
  let fromSaved: string | null = null;
  /** Bumped by each load, so one still waiting for its file gives way to a later one. */
  let loadId = 0;

  /** The player, made again after letGo. */
  function current(): Player {
    if (player) return player;
    const made = audio.createAudioPlayer(null, {
      updateInterval: STATUS_INTERVAL_MS,
      keepAudioSessionActive: keepSession,
    });
    player = made;
    playerSub = made.addListener('playbackStatusUpdate', (s) => {
      if (s.error && fromSaved !== null) {
        dropAhead(fromSaved);
        fromSaved = null;
      }
      const status: EngineStatus = {
        positionMs: Math.round(s.currentTime * 1000),
        durationMs: Number.isFinite(s.duration) ? Math.round(s.duration * 1000) : undefined,
        playing: s.playing,
        didJustFinish: s.didJustFinish,
        error: s.error ?? null,
        busy: !s.isLoaded || s.isBuffering,
      };
      [...listeners].forEach((cb) => cb(status));
    });
    return made;
  }

  function discard(): void {
    loadId += 1;
    if (warmed !== null) unwarm(audio, warmed);
    warmed = null;
    fromSaved = null;
    playerSub?.remove();
    playerSub = null;
    player?.remove();
    player = null;
  }

  current();
  return {
    async load(url) {
      const mine = ++loadId;
      // Pause before replacing, otherwise the previous source can replay.
      current().pause();
      const local = isSavingAhead(url) ? await finishAhead(url, AHEAD_WAIT_MS) : savedAhead(url);
      if (mine !== loadId) return;
      const target = current();
      const uri = local ?? url;
      fromSaved = local === null ? null : url;
      // A file warmed by warmAudio is picked up here by its URL. Handing that copy over can throw
      // (Expo Go on iOS does, for every warmed ayah file); the native side has let go of it by then,
      // so asking again loads the file from the network. Without this the next ayah never started.
      try {
        target.replace({ uri });
      } catch {
        target.replace({ uri });
      }
      if (warmed !== null && warmed !== url) {
        unwarm(audio, warmed);
        warmed = null;
      }
      const at = warm.indexOf(url);
      if (at >= 0) {
        warm.splice(at, 1);
        warmed = url;
      }
    },
    preload: warmAudio,
    play: () => current().play(),
    pause: () => player?.pause(),
    seekTo: (ms) => current().seekTo(ms / 1000),
    setRate: (rate) => player?.setPlaybackRate(rate),
    onStatus(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    release: discard,
    letGo() {
      if (!keepSession || !player) return;
      player.pause();
      if (onLockScreen) {
        onLockScreen = false;
        player.clearLockScreenControls();
      }
      discard();
    },
    showOnLockScreen(meta) {
      const target = current();
      if (onLockScreen) {
        target.updateLockScreenMetadata(meta);
        return;
      }
      onLockScreen = true;
      target.setActiveForLockScreen(true, meta, { showSeekForward: false, showSeekBackward: false });
    },
    hideFromLockScreen() {
      if (!onLockScreen) return;
      onLockScreen = false;
      player?.clearLockScreenControls();
    },
  };
}

/**
 * An engine for recitation. On iOS it holds the audio session from one ayah to the next: given up at
 * the end of each, the session is taken from the ayah after it while that is still loading, which
 * crackles or falls silent. Android has no such delay, and there it would only hold other apps back.
 */
export function createReciteEngine(): AudioEngine {
  return createExpoEngine({ keepSession: Platform.OS === 'ios' });
}
