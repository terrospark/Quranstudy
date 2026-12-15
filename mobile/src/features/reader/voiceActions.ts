// What a voice command means on screen: where it goes, how it is named back to the Learner,
// and which speed or repeat it picks. Kept apart from the sheet so it can be tested without a phone.
import type { Chapter } from '../../api/types';
import { JUZ_STARTS } from '../progress/quranIndex';
import { listenText } from './listenText';
import { chapterForPage } from './PageJump';
import type { VoiceCommand } from './voiceCommands';

type Named = Pick<Chapter, 'id' | 'nameSimple'>;

/** The screen a place command opens, or null for a command that is not a place. */
export function voicePath(command: VoiceCommand, chapters: readonly Chapter[]): string | null {
  switch (command.type) {
    case 'jumpChapter':
      return `/reader/${command.chapter}`;
    case 'jumpAyah':
      return `/reader/${command.chapter}?verse=${command.verse}`;
    case 'jumpJuz': {
      const start = JUZ_STARTS[command.juz - 1];
      return start ? `/reader/${start[0]}?verse=${start[1]}` : null;
    }
    case 'jumpPage':
      return `/reader/${chapterForPage(chapters, command.page)}?page=${command.page}`;
    case 'search':
      return `/search?q=${encodeURIComponent(command.query)}`;
    default:
      return null;
  }
}

/** The command said back in the Learner's language, shown while it is being done. */
export function describeCommand(command: VoiceCommand, chapters: readonly Named[]): string {
  const name = (id: number) => chapters.find((c) => c.id === id)?.nameSimple ?? String(id);
  switch (command.type) {
    case 'play':
      return listenText.understoodPlay;
    case 'pause':
      return listenText.understoodPause;
    case 'nextAyah':
      return listenText.understoodNext;
    case 'previousAyah':
      return listenText.understoodPrevious;
    case 'repeat':
      return listenText.understoodRepeat(command.times);
    case 'slower':
      return listenText.understoodSlower;
    case 'faster':
      return listenText.understoodFaster;
    case 'normalSpeed':
      return listenText.understoodNormalSpeed;
    case 'jumpChapter':
      return listenText.understoodSurah(name(command.chapter));
    case 'jumpAyah':
      return `${listenText.understoodSurah(name(command.chapter))} · ${listenText.saidAyah(`${command.chapter}:${command.verse}`)}`;
    case 'jumpJuz':
      return listenText.understoodJuz(command.juz);
    case 'jumpPage':
      return listenText.understoodPage(command.page);
    case 'search':
      return listenText.understoodSearch(command.query);
  }
}

/** The speed a speed command moves to from `rate`, or null when there is no step that way. */
export function rateFor(command: 'slower' | 'faster' | 'normalSpeed', rates: readonly number[], rate: number): number | null {
  if (command === 'normalSpeed') return rates.includes(1) ? 1 : null;
  const sorted = [...rates].sort((a, b) => a - b);
  const to = command === 'slower' ? sorted.filter((r) => r < rate).pop() : sorted.find((r) => r > rate);
  return to ?? null;
}

/** The repeat setting nearest to what was asked for: "repeat four times" picks 5 from 1, 2, 3, 5. */
export function repeatFor(times: number, options: readonly number[]): number | null {
  if (options.length === 0 || times < 1) return null;
  return options.reduce((best, o) => (Math.abs(o - times) < Math.abs(best - times) || (Math.abs(o - times) === Math.abs(best - times) && o > best) ? o : best));
}
