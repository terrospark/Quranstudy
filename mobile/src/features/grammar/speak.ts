/**
 * Plays a lesson clip (ADR 0021). One player for every lesson line: a new tap stops the line
 * before. Separate from the recitation engine, and only ever given bundled teaching clips.
 */
type ExpoAudio = typeof import('expo-audio');
type Player = ReturnType<ExpoAudio['createAudioPlayer']>;

let player: Player | null = null;
let modeSet = false;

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
    if (player) {
      player.pause();
      player.replace(clip);
    } else {
      player = audio.createAudioPlayer(clip);
    }
    void player.seekTo(0);
    player.play();
  } catch {
    // A clip that cannot play is a silent tap, never a crash in the middle of a lesson.
  }
}

/** Stops the line being read, when the lesson closes or the page turns. */
export function stopSpeaking(): void {
  try {
    player?.pause();
  } catch {
    // Nothing to stop.
  }
}
