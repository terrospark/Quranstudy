/**
 * Plays a lesson clip (ADR 0021). One player for every lesson line: a new tap stops the line
 * before. Separate from the recitation engine, and only ever given bundled teaching clips.
 */
type ExpoAudio = typeof import('expo-audio');
type Player = ReturnType<ExpoAudio['createAudioPlayer']>;

let player: Player | null = null;
let modeSet = false;
let playing: number | null = null;
const warmed = new Set<number>();

function expoAudio(): ExpoAudio | null {
  try {
    // Lazy, so screens that never speak never load the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-audio') as ExpoAudio;
  } catch {
    return null;
  }
}

/** Plays a bundled clip from the start. Quietly does nothing where audio is unavailable. */
export function speak(clip: number): void {
  const audio = expoAudio();
  if (!audio) return;
  try {
    if (!modeSet) {
      modeSet = true;
      // The same mode as the recitation engine, so neither undoes the other; plays with the
      // ringer switch off, as a learner expects of a lesson they tapped.
      void audio
        .setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' })
        .catch(() => {
          modeSet = false;
        });
    }
    if (!player) {
      player = audio.createAudioPlayer(clip);
    } else if (clip === playing) {
      // The same line again: already loaded, so only wind it back.
      player.pause();
      void player.seekTo(0);
    } else {
      player.pause();
      player.replace(clip);
    }
    playing = clip;
    player.play();
  } catch {
    // A clip that cannot play is a silent tap, never a crash in the middle of a lesson.
  }
}

/**
 * Loads a clip before it is asked for, so the tap that plays it does not wait for the file.
 * Called by whatever draws a speaker; each clip is loaded once until the lesson closes.
 */
export function warm(clip: number): void {
  if (warmed.has(clip)) return;
  const audio = expoAudio();
  if (!audio) return;
  warmed.add(clip);
  try {
    void audio.preload(clip).catch(() => {
      warmed.delete(clip);
    });
  } catch {
    warmed.delete(clip);
  }
}

/** Stops the line being read. When the lesson closes (`close`), also lets go of the loaded clips. */
export function stopSpeaking(close = false): void {
  try {
    player?.pause();
  } catch {
    // Nothing to stop.
  }
  if (!close || warmed.size === 0) return;
  warmed.clear();
  try {
    void expoAudio()
      ?.clearAllPreloadedSources()
      .catch(() => {});
  } catch {
    // Nothing loaded to let go of.
  }
}
