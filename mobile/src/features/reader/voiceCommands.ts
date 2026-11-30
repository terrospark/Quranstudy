import type { Chapter } from '../../api/types';

export type VoiceCommand =
  | { type: 'nextAyah' }
  | { type: 'previousAyah' }
  | { type: 'nextWord' }
  | { type: 'previousWord' }
  | { type: 'jumpChapter'; chapter: number }
  | { type: 'jumpAyah'; chapter: number; verse: number }
  | { type: 'jumpJuz'; juz: number }
  | { type: 'jumpPage'; page: number }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'stop' }
  | { type: 'search'; query: string };

const clean = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9: -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const chapterNameKeys = (value: string) => {
  const compact = clean(value).replace(/[^a-z0-9]/g, '');
  const withoutArticle = compact.replace(/^(?:ash|ath|adh|akh|al|an|ar|as|at|az|ad|am|ab|af|aq|ay)/, '');
  const collapseRepeats = (name: string) => name.replace(/(.)\1+/g, '$1');
  return new Set([compact, collapseRepeats(compact), withoutArticle, collapseRepeats(withoutArticle)]);
};

function chapterNumber(value: string, chapters: Chapter[]): number | null {
  const numeric = Number(value.trim());
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 114) return numeric;
  const wanted = chapterNameKeys(value.replace(/^(?:surah|chapter)\s+/, ''));
  const found = chapters.find((chapter) =>
    [chapter.nameSimple, chapter.translatedName].some((name) =>
      [...chapterNameKeys(name)].some((candidate) => wanted.has(candidate)),
    ),
  );
  return found?.id ?? null;
}

export function parseVoiceCommand(
  transcript: string,
  chapters: Chapter[],
  currentChapter: number,
): VoiceCommand | null {
  const text = clean(transcript).replace(/^(?:please\s+)?/, '');
  if (!text) return null;

  if (/^(?:next|go to next) (?:ayah|verse)$/.test(text)) return { type: 'nextAyah' };
  if (/^(?:previous|prev|go to previous|go to prev) (?:ayah|verse)$/.test(text)) return { type: 'previousAyah' };
  if (/^(?:next|go to next) word$/.test(text)) return { type: 'nextWord' };
  if (/^(?:previous|prev|go to previous|go to prev) word$/.test(text)) return { type: 'previousWord' };
  if (/^(?:play|resume|start playback)$/.test(text)) return { type: 'play' };
  if (/^(?:pause|pause playback)$/.test(text)) return { type: 'pause' };
  if (/^(?:stop|stop playback)$/.test(text)) return { type: 'stop' };

  const search = text.match(/^(?:search for|find|look up|look for)\s+(.+)$/);
  if (search?.[1]) return { type: 'search', query: search[1].trim() };

  const juz = text.match(/^(?:(?:go to|jump to)\s+)?juz(?:\s+number)?\s+(\d{1,2})$/);
  if (juz?.[1]) {
    const number = Number(juz[1]);
    return number >= 1 && number <= 30 ? { type: 'jumpJuz', juz: number } : null;
  }

  const page = text.match(/^(?:(?:go to|jump to)\s+)?page\s+(\d{1,3})$/);
  if (page?.[1]) {
    const number = Number(page[1]);
    return number >= 1 && number <= 604 ? { type: 'jumpPage', page: number } : null;
  }

  const keyedAyah = text.match(/^(?:(?:go to|jump to|open|read)\s+)?(?:(?:ayah|verse)\s+)?(\d{1,3})\s*:\s*(\d{1,3})$/);
  if (keyedAyah?.[1] && keyedAyah[2]) {
    const targetChapter = Number(keyedAyah[1]);
    const targetVerse = Number(keyedAyah[2]);
    const chapter = chapters.find((item) => item.id === targetChapter);
    return chapter && targetVerse >= 1 && targetVerse <= chapter.versesCount
      ? { type: 'jumpAyah', chapter: targetChapter, verse: targetVerse }
      : null;
  }

  const verseInChapter = text.match(
    /^(?:(?:go to|jump to|open|read)\s+)?(?:ayah|verse)\s+(\d{1,3})(?:\s+(?:of|in)\s+(?:surah|chapter)\s+(.+))?$/,
  );
  if (verseInChapter?.[1]) {
    const targetChapter = verseInChapter[2] ? chapterNumber(verseInChapter[2], chapters) : currentChapter;
    const targetVerse = Number(verseInChapter[1]);
    const chapter = chapters.find((item) => item.id === targetChapter);
    return chapter && targetVerse >= 1 && targetVerse <= chapter.versesCount
      ? { type: 'jumpAyah', chapter: chapter.id, verse: targetVerse }
      : null;
  }

  const chapterCommand = text.match(/^(?:(?:go to|jump to|open|read)\s+)?(?:surah|chapter)\s+(.+)$/);
  if (chapterCommand?.[1]) {
    const target = chapterNumber(chapterCommand[1], chapters);
    return target ? { type: 'jumpChapter', chapter: target } : null;
  }

  return null;
}
