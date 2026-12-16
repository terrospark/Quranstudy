import { router } from '../../navigation/router';
import { useMemo } from 'react';
import { useChapters } from '../../api/queries';
import { listenText } from './listenText';
import { RATES, REPEAT_AYAH, usePlaybackSheet } from './usePlaybackSheet';
import { describeCommand, rateFor, repeatFor, voicePath } from './voiceActions';
import { mayGoOn, parseHeard, voiceVocabulary, type VoiceCommand } from './voiceCommands';
import { VoiceCommandSheet, type VoicePhraseGroup, type VoiceUnderstood } from './VoiceCommandSheet';

/** How long a guess must hold before it is acted on while the phone still listens. */
const SETTLE_PLAIN_MS = 700;
const SETTLE_PLACE_MS = 1300;

/** What the screen under the sheet does itself. Each returns null when done, or why it could not. */
export interface VoiceScreen {
  /** The surah on screen, for "ayah 12" and "next surah". */
  chapter: number;
  play: () => string | null;
  pause: () => string | null;
  /** `last` is the number of ayat in the surah on screen, when known. */
  step: (by: 1 | -1, last: number | undefined) => string | null;
  /** An ayah of the surah on screen, done in place (the Listen screen jumps the recitation). */
  goToAyah?: (verse: number) => string | null;
  /** Called with what was done, for a screen that shows it briefly. */
  onDone?: (said: string) => void;
}

interface Props {
  screen: VoiceScreen;
  groups?: readonly VoicePhraseGroup[];
  onClose: () => void;
}

/**
 * The voice sheet with the commands every screen shares: going to a surah, ayah, juz or page,
 * searching, and the Learner's repeat and speed. Play, pause and stepping are the screen's own.
 * Mounted only while open, so the reader does not follow the player while nobody is speaking.
 */
export function VoiceCommands({ screen, groups, onClose }: Props) {
  const chapters = useChapters().data;
  const sheet = usePlaybackSheet();
  const vocabulary = useMemo(() => voiceVocabulary(chapters ?? []), [chapters]);

  const run = (command: VoiceCommand): string | null => {
    const done = (said: string) => {
      screen.onDone?.(said);
      return null;
    };
    switch (command.type) {
      case 'play':
        return screen.play();
      case 'pause':
        return screen.pause();
      case 'nextAyah':
      case 'previousAyah':
        return screen.step(command.type === 'nextAyah' ? 1 : -1, chapters?.find((c) => c.id === screen.chapter)?.versesCount);
      case 'repeat': {
        if (!sheet.canSetPrefs) return listenText.voiceNoPrefs;
        const times = repeatFor(command.times, REPEAT_AYAH.map((r) => r.value));
        if (times === null) return listenText.voiceMissedBody;
        sheet.choosePrefs({ repeatAyah: times as (typeof REPEAT_AYAH)[number]['value'] });
        return done(listenText.saidRepeat(times));
      }
      case 'slower':
      case 'faster':
      case 'normalSpeed': {
        if (!sheet.canSetPrefs) return listenText.voiceNoPrefs;
        if (!sheet.canSetRate) return listenText.voiceMissedBody;
        const rate = rateFor(command.type, RATES.map((r) => r.value), sheet.prefs.rate);
        if (rate === null) return listenText.voiceNoStep;
        sheet.choosePrefs({ rate });
        return done(command.type === 'normalSpeed' ? listenText.saidNormalSpeed : listenText.saidSpeed(rate));
      }
      case 'jumpAyah':
        if (command.chapter === screen.chapter && screen.goToAyah) return screen.goToAyah(command.verse);
      // falls through: another surah is a place to go to
      default: {
        const path = voicePath(command, chapters ?? []);
        if (!path) return listenText.voiceMissedBody;
        if (command.type === 'search') router.navigate(path as never);
        else router.replace(path as never);
        return null;
      }
    }
  };

  const interpret = (heard: readonly string[]): VoiceUnderstood | null => {
    // Until the surah list loads, only commands without a name can be understood.
    const list = chapters ?? [];
    const found = parseHeard(heard, { chapters: list, currentChapter: screen.chapter });
    if (!found) return null;
    const { command } = found;
    return {
      label: describeCommand(command, list),
      settleMs: mayGoOn(command) ? SETTLE_PLACE_MS : SETTLE_PLAIN_MS,
      run: () => run(command),
    };
  };

  return <VoiceCommandSheet autoStart groups={groups} vocabulary={vocabulary} interpret={interpret} onClose={onClose} />;
}
