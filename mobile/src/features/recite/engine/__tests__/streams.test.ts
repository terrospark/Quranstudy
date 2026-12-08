import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { inflateRawSync } from 'zlib';

import type { RecitePassage } from '../../useRecitePassage';
import { expectedForPassage, parseOpeners, parseSurahReference } from '../reference';
import { createTracker } from '../tracker';
import type { SurahReference, SymbolEvent } from '../types';

// Recorded symbol streams (tools/recite/make_fixtures.py: real reciters through the real model)
// replayed through the tracker.

interface StreamFixture {
  case: string;
  passage: { chapter: number; from: number; to: number };
  events: SymbolEvent[];
  expect: { said: 'all' | number[]; retry: number[]; slips: number[] };
}

const fixturesDir = join(__dirname, '..', '__fixtures__');
const referenceDir = join(__dirname, '..', '..', '..', '..', '..', 'modules', 'jariya-recite', 'ios', 'Resources', 'reference');

const inflate = (file: string) => inflateRawSync(readFileSync(join(referenceDir, file))).toString('utf8');
const reference = (chapter: number): SurahReference =>
  parseSurahReference(inflate(`${String(chapter).padStart(3, '0')}.json.deflate`));
const openers = parseOpeners(inflate('000.json.deflate'));

/** A passage shaped like the API's, with the reference's word counts (only the counts matter). */
function passageOf({ chapter, from, to }: StreamFixture['passage'], ref: SurahReference): RecitePassage {
  const ayat = [];
  for (let number = from; number <= to; number++) {
    const count = ref.ayat[number - 1]!.length;
    ayat.push({
      verseKey: `${chapter}:${number}`,
      number,
      words: Array.from({ length: count }, (_, i) => ({ text: `w${i + 1}`, key: `${chapter}:${number}:${i + 1}`, audioUrl: null })),
    });
  }
  return { chapter, surahName: String(chapter), from, to, ayat };
}

const fixtures: StreamFixture[] = readdirSync(fixturesDir)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => JSON.parse(readFileSync(join(fixturesDir, name), 'utf8')) as StreamFixture);

const indices = (flags: boolean[]) => flags.flatMap((on, i) => (on ? [i] : []));

/**
 * Clean recordings must come out with every word said and no slip. noise_10db is held to its own
 * `expect` instead: at 10 dB its word 12 (ٱلدِّينِ) is heard as a lone ن (ruling R11b).
 */
const mustBePerfect = /^(fatiha_|ikhlas_|restart_|waqf_mid_ayah$)/;

it('has the recorded cases', () => {
  expect(fixtures.map((f) => f.case)).toEqual([
    'fatiha_alafasy',
    'fatiha_husary',
    'fatiha_minshawy',
    'ikhlas_husary',
    'ikhlas_istiadha',
    'noise_10db',
    'restart_ayah_start',
    'restart_two_back',
    'skip_word',
    'waqf_mid_ayah',
    'wrong_ayah',
  ]);
});

describe.each(fixtures.map((f) => [f.case, f] as const))('%s', (name, fixture) => {
  const ref = reference(fixture.passage.chapter);
  const words = expectedForPassage(passageOf(fixture.passage, ref), new Map([[ref.chapter, ref]]));
  const firstIsBasmalah = fixture.passage.chapter === 1 && fixture.passage.from === 1;

  const tracker = createTracker(words, openers, { firstIsBasmalah });
  for (const event of fixture.events) tracker.push(event);
  const end = tracker.snapshot();

  const said = end.states.flatMap((state, i) => (state === 'said' ? [i] : []));
  const allIndices = words.map((_, i) => i);

  it('says the expected words', () => {
    expect(said).toEqual(fixture.expect.said === 'all' ? allIndices : fixture.expect.said);
  });

  it('shows amber on the expected word', () => {
    expect(end.retry && end.cursor < words.length ? [end.cursor] : []).toEqual(fixture.expect.retry);
  });

  it('counts the expected slips', () => {
    expect(indices(end.slipped)).toEqual(fixture.expect.slips);
  });

  if (mustBePerfect.test(name)) {
    it('ends with every word said and no slip', () => {
      expect(said).toEqual(allIndices);
      expect(indices(end.slipped)).toEqual([]);
    });
  }
});
