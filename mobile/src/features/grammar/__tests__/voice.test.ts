import { CHAPTERS } from '../chapters';
import { NOTICE } from '../content/notice';
import { PRACTICE } from '../practice';
import { splitRuns } from '../pages';
import { clipFor, drillLine, isLoneLetters, listenRounds } from '../voice';
import { CLIPS, READ_BY, REAL } from '../voiceClips';
import awaiting from '../voiceAwaiting.json';

describe('clipFor', () => {
  it('finds a clip by its exact text, ignoring Unicode form and outer spaces', () => {
    expect(clipFor('هَذَا كِتَابٌ.')).not.toBeNull();
    expect(clipFor('  هَذَا كِتَابٌ.  '.normalize('NFD'))).toBe(clipFor('هَذَا كِتَابٌ.'));
  });

  it('stays quiet for text that has no clip, rather than reading something else', () => {
    expect(clipFor('هَذَا كِتَابٌ عَجِيبٌ.')).toBeNull(); // not a lesson line
    expect(clipFor('')).toBeNull();
    expect(clipFor(undefined)).toBeNull();
  });

  // voiceAwaiting.json is written by tools/voice/export-lines.mjs: the lines sent to be recorded
  // whose clips are not back yet. Any other silent line is a mistake.
  it('stays quiet for a letter on its own, which the voice cannot say truly', () => {
    const words = CHAPTERS.flatMap((c) => c.words.map((w) => w.ar));
    const lone = words.filter(isLoneLetters);
    expect(lone.length).toBeGreaterThan(20);
    for (const w of lone) if (!REAL.has(w.normalize('NFC').trim())) expect(clipFor(w)).toBeNull();
    // Whole words keep their voice.
    expect(words.some((w) => !isLoneLetters(w) && clipFor(w) !== null)).toBe(true);
  });

  it('has a clip for every word, example and spoken explanation run in the Route, bar those sent to be recorded', () => {
    const silent: string[] = [];
    for (const c of CHAPTERS) {
      for (const w of [...c.words, ...c.examples]) if (!clipFor(w.ar)) silent.push(w.ar);
      for (const p of c.teach)
        for (const r of splitRuns(p)) if (r.ar && !r.text.includes('ـ') && !clipFor(r.text)) silent.push(r.text);
    }
    for (const n of Object.values(NOTICE)) {
      for (const w of n.words) if (!clipFor(w.ar)) silent.push(w.ar);
      for (const said of [n.shares, ...Object.values(n.also ?? {})])
        for (const r of splitRuns(said)) if (r.ar && !r.text.includes('ـ') && !clipFor(r.text)) silent.push(r.text);
    }
    for (const d of Object.values(PRACTICE).flat()) {
      const line = drillLine(d);
      if (line && !clipFor(line)) silent.push(line);
    }
    // Lone letters are silent on purpose (see isLoneLetters).
    expect(silent.filter((t) => !isLoneLetters(t.normalize('NFC').trim()) && !(awaiting as string[]).includes(t.normalize('NFC').trim()))).toEqual([]);
  });
});

it('only calls a line or a lesson read by a person when that recording is in the app', () => {
  for (const text of REAL) expect(CLIPS[text]).toBeDefined();
  if (REAL.size === 0) expect(READ_BY).toEqual({});
});

describe('drillLine', () => {
  const base = { id: 'x.1', prompt: '', why: '', answer: 1 };
  it('fills the gap with the right answer when the options are Arabic', () => {
    expect(drillLine({ ...base, ar: 'ـــ كِتَابٌ', options: ['ذَلِكَ', 'هَذَا'], optionsAr: true })).toBe('هَذَا كِتَابٌ');
  });
  it('reads the sentence as it is when the options are English', () => {
    expect(drillLine({ ...base, ar: 'هَذَا قَلَمٌ', options: ['a', 'b'], optionsAr: false })).toBe('هَذَا قَلَمٌ');
  });
  it('has nothing to read without a sentence', () => {
    expect(drillLine({ ...base, options: ['a', 'b'], optionsAr: false })).toBeUndefined();
  });
});

describe('listenRounds', () => {
  it('plays a word that is among three different options, at the given answer', () => {
    for (const c of CHAPTERS) {
      for (const r of listenRounds(c.words)) {
        expect(r.options).toHaveLength(3);
        expect(new Set(r.options.map((o) => o.ar)).size).toBe(3);
        expect(r.options[r.answer]).toBe(r.word);
        expect(clipFor(r.word.ar)).not.toBeNull();
      }
    }
  });

  it('gives up to three rounds, moving the answer so it is not always in one place', () => {
    const rounds = listenRounds(CHAPTERS.find((c) => c.words.filter((w) => clipFor(w.ar)).length >= 6)!.words);
    expect(rounds).toHaveLength(3);
    expect(rounds.map((r) => r.answer)).toEqual([0, 1, 2]);
    expect(new Set(rounds.map((r) => r.word.ar)).size).toBe(3);
  });

  it('skips a chapter with fewer than three voiced words', () => {
    expect(listenRounds([{ ar: 'هَذَا كِتَابٌ.', en: 'x' }])).toEqual([]);
  });
});
