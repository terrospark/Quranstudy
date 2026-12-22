import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { page1Verses } from '../../../test-utils/page1';
import { LessonWords } from '../LessonMushaf';

const mockVerses = page1Verses;
jest.mock('../../../api/queries', () => ({
  ...jest.requireActual('../../../api/queries'),
  useVerseByKey: (key: string) => ({ data: mockVerses.find((v) => v.verseKey === key), isError: false, refetch: jest.fn() }),
}));
jest.mock('../../reader/studyGlyph', () => ({ useStudyGlyph: () => undefined }));

/**
 * Quran content outside the reader stays right to left when the interface itself is Arabic.
 * Under `I18nManager.forceRTL(true)` React Native flips `row-reverse` and `textAlign: 'right'`,
 * so every style that uses them for Arabic must also pin `direction: 'ltr'` (`quranLtr`).
 */
const SRC = join(__dirname, '..', '..', '..');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' || name === '__fixtures__' ? [] : walk(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });

const FILES = [
  'features/roots/WordAyahRow.tsx',
  'features/roots/RootAyahRow.tsx',
  'features/tafsir/AyahStudy.tsx',
  'features/grammar/ItemBody.tsx',
  'features/lessons/LessonMushaf.tsx',
  'features/lessons/LessonParts.tsx',
  'features/lessons/QuranLessonScreen.tsx',
  'features/lessons/LitMushafPage.tsx',
].map((f) => join(SRC, f)).concat(walk(join(SRC, 'features/recite')), walk(join(SRC, 'features/hifzTest')));

/** Styles whose direction is already pinned by the row that holds them (direction is inherited). */
const INHERITS: Record<string, string[]> = {
  'ItemBody.tsx': ['sentenceWord'], // inside sentenceRow
  'QuizSession.tsx': ['optionText'], // inside option
};

/** The `name: { ... }` style object around an index: its name and its text. */
function styleAround(source: string, at: number): { name: string; body: string } {
  let depth = 0;
  let open = at;
  for (; open >= 0; open--) {
    if (source[open] === '}') depth++;
    else if (source[open] === '{') {
      if (depth === 0) break;
      depth--;
    }
  }
  let close = at;
  for (depth = 0; close < source.length; close++) {
    if (source[close] === '{') depth++;
    else if (source[close] === '}') {
      if (depth === 0) break;
      depth--;
    }
  }
  const name = /([A-Za-z0-9_]+)\s*:\s*$/.exec(source.slice(0, open))?.[1] ?? '';
  return { name, body: source.slice(open, close + 1) };
}

function unpinned(pattern: RegExp): string[] {
  const out: string[] = [];
  for (const file of FILES) {
    const source = readFileSync(file, 'utf8');
    const short = file.split('/').pop() ?? file;
    for (const m of source.matchAll(pattern)) {
      const { name, body } = styleAround(source, m.index);
      if (body.includes('...quranLtr')) continue;
      if (INHERITS[short]?.includes(name)) continue;
      out.push(`${short}: ${name}`);
    }
  }
  return out;
}

describe('Quran content keeps its direction in a right-to-left interface', () => {
  it('pins every row-reverse row of Arabic words', () => {
    expect(unpinned(/flexDirection:\s*'row-reverse'/g)).toEqual([]);
  });

  it("pins every right-aligned Arabic text, itself or through its row", () => {
    expect(unpinned(/textAlign:\s*'right'/g)).toEqual([]);
  });

  it('the scan really sees the rows it guards', () => {
    const rows = FILES.reduce((n, f) => n + (readFileSync(f, 'utf8').match(/flexDirection:\s*'row-reverse'/g)?.length ?? 0), 0);
    expect(rows).toBeGreaterThanOrEqual(16);
  });

  it("a lesson's Mushaf words render with direction ltr and row-reverse", async () => {
    await render(<LessonWords places={['1:1:1', '1:1:2', '1:2:1']} size={30} />);
    for (const id of ['lesson-words', 'mushaf-ayah-1:1', 'mushaf-ayah-1:2']) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject({ direction: 'ltr', flexDirection: 'row-reverse' });
    }
  });
});

describe('SwiftUI screens use direction-aware chevrons', () => {
  it('has no chevron.left or chevron.right under src/screens', () => {
    const hits = walk(join(SRC, 'screens')).filter((f) => /chevron\.(left|right)\b/.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});
