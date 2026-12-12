import fs from 'fs';
import http from 'http';
import path from 'path';
import { STOPS, stopLocation } from '../stops';

/**
 * Every Stop names its words by Quran Foundation position. This test proves each position is a
 * real word of that ayah and, where a Stop carries a `witness`, that the word there is the one we
 * mean (by QF's own transliteration). The lock holds only positions, word types and QF
 * transliterations: no Quran Arabic.
 *
 * Refresh the lock against a running Jariya server:
 *   LOCK_STOPS=http://localhost:3000 npx jest stopPositions
 */
interface LockedWord {
  charType: string;
  transliteration: string;
}
type Lock = Record<string, LockedWord>;

const LOCK_FILE = path.join(__dirname, 'stopPositions.lock.json');
const positions = (stop: (typeof STOPS)[number]) => [...stop.answer, ...(stop.partner ?? [])];
const needed = [...new Set(STOPS.flatMap((s) => positions(s).map((p) => stopLocation(s, p))))].sort();
const verseKeys = [...new Set(STOPS.map((s) => s.verseKey))];
/** "wa-ulāika" and "ulāika" are the same word for a Learner hunting it. */
const bare = (t: string | undefined) => (t ?? '').replace(/^(wa|fa)-/, '');
/** The same word appears elsewhere in the ayah, and the question singles out the answer. */
const TWINS_ALLOWED: Record<string, readonly number[]> = {
  // "the name that comes right after the small word ilā": the first ib'rāhīma (10) follows maqāmi.
  'route-ibrahim': [10],
};

/** Node's own http: the test setup replaces global fetch with a mock. */
const getJson = (url: string) =>
  new Promise<unknown>((resolve, reject) => {
    http
      .get(url, (res) => {
        let data = '';
        res.on('data', (c: Buffer) => (data += c.toString()));
        res.on('end', () => (res.statusCode === 200 ? resolve(JSON.parse(data)) : reject(new Error(`${url}: HTTP ${res.statusCode}`))));
      })
      .on('error', reject);
  });

async function refresh(base: string): Promise<Lock> {
  const lock: Lock = {};
  for (const verseKey of [...new Set(STOPS.map((s) => s.verseKey))]) {
    const body = (await getJson(`${base}/v1/content/verses/${verseKey}`)) as {
      verse: { words: { position: number; char_type_name: string; transliteration?: { text?: string } }[] };
    };
    for (const w of body.verse.words) {
      const location = `${verseKey}:${w.position}`;
      lock[location] = { charType: w.char_type_name, transliteration: w.transliteration?.text ?? '' };
    }
  }
  return lock;
}

describe('Stop positions point at the words we mean', () => {
  let lock: Lock;

  beforeAll(async () => {
    const base = process.env.LOCK_STOPS;
    if (base) {
      lock = await refresh(base);
      const sorted = Object.fromEntries(Object.keys(lock).sort().map((k) => [k, lock[k]]));
      fs.writeFileSync(LOCK_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
    } else {
      lock = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8')) as Lock;
    }
  });

  it('has every position in the lock, and each is a word', () => {
    for (const location of needed) {
      expect({ location, charType: lock[location]?.charType }).toEqual({ location, charType: 'word' });
    }
  });

  it('finds the witnessed word at each answer position', () => {
    for (const stop of STOPS.filter((s) => s.witness)) {
      expect(stop.witness).toHaveLength(stop.answer.length);
      stop.answer.forEach((p, i) => {
        const location = stopLocation(stop, p);
        expect({ location, word: lock[location]?.transliteration }).toEqual({ location, word: stop.witness?.[i] });
      });
    }
  });

  it('has no second copy of an answer word that would be marked wrong', () => {
    for (const stop of STOPS) {
      const answers = new Set(stop.answer.map((p) => bare(lock[stopLocation(stop, p)]?.transliteration)));
      const twins = Object.entries(lock)
        .filter(([loc, w]) => {
          const [s, a, p] = loc.split(':');
          return `${s}:${a}` === stop.verseKey && w.charType === 'word' && !stop.answer.includes(Number(p));
        })
        .filter(([, w]) => answers.has(bare(w.transliteration)))
        .map(([loc]) => Number(loc.split(':')[2]))
        .filter((p) => !(TWINS_ALLOWED[stop.id] ?? []).includes(p));
      expect({ stop: stop.id, twins }).toEqual({ stop: stop.id, twins: [] });
    }
  });

  it('lock holds no Quran Arabic', () => {
    expect(fs.readFileSync(LOCK_FILE, 'utf8')).not.toMatch(/[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/);
  });
});
