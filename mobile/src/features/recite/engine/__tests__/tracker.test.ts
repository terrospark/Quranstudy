import { KNOT_MS, STABLE_LAG_MS } from '../constants';
import { createTracker, type Tracker, type TrackerSnapshot } from '../tracker';
import type { ExpectedWord, HeardSymbol, Openers, SymbolEvent } from '../types';

// Real reference forms (tools/recite/build_reference.py output), so the tests exercise the same
// symbols the model emits.
const W = (mid: string, forms: Partial<Pick<ExpectedWord, 'stop' | 'start' | 'joined'>> = {}): ExpectedWord => ({
  key: mid,
  mid,
  stop: forms.stop ?? mid,
  start: forms.start ?? mid,
  joined: forms.joined ?? null,
});

/** 1:1 (the basmalah as an ayah). */
const BASMALAH = [
  W('بِسمِ', { stop: 'بِسم' }),
  W('للَااهِ', { stop: 'للَااااه', start: 'ءَللَااهِ' }),
  W('ررَحمَاانِ', { stop: 'ررَحمَاااان', start: 'ءَررَحمَاانِ' }),
  W('ررَحِۦۦۦۦم', { start: 'ءَررَحِۦۦۦۦم' }),
];

/** 1:2-1:4. */
const FATIHA = [
  W('ءَلحَمدُ', { stop: 'ءَلحَمدڇ' }),
  W('لِللَااهِ', { stop: 'لِللَااااه' }),
  W('رَببِ', { stop: 'رَببڇ' }),
  W('لعَاالَمِۦۦۦۦن', { start: 'ءَلعَاالَمِۦۦۦۦن' }),
  W('ءَررَحمَاانِ', { stop: 'ءَررَحمَاااان' }),
  W('ررَحِۦۦۦۦم', { start: 'ءَررَحِۦۦۦۦم' }),
  W('مَاالِكِ', { stop: 'مَاالِك' }),
  W('يَومِ', { stop: 'يَوووم' }),
  W('ددِۦۦۦۦن', { start: 'ءَددِۦۦۦۦن' }),
];

/** 2:255, words 1-12. */
const KURSI = [
  W('ءَللَااهُ', { stop: 'ءَللَااااه' }),
  W('لَاااا', { stop: 'لَاا' }),
  W('ءِلَااهَ', { stop: 'ءِلَااااه' }),
  W('ءِللَاا'),
  W('هُوَ', { stop: 'هُۥۥ' }),
  W('لحَييُ', { stop: 'لحَيي', start: 'ءَلحَييُ' }),
  W('لقَييُۥۥمُ', { stop: 'لقَييُۥۥۥۥم', start: 'ءَلقَييُۥۥمُ' }),
  W('لَاا'),
  W('تَءخُذُهُۥۥ', { stop: 'تَءخُذُه' }),
  W('سِنَتُ', { stop: 'سِنَه' }),
  W('وووَلَاا', { start: 'وَلَاا' }),
  W('نَومُ', { stop: 'نَوووم' }),
];

/** 112:1. */
const IKHLAS = [W('قُل'), W('هُوَ', { stop: 'هُۥۥ' }), W('للَااهُ', { stop: 'للَااااه', start: 'ءَللَااهُ' }), W('ءَحَدڇ')];

const OPENERS: Openers = {
  istiadha: ['ءَعُۥۥذُبِللََهِمِنَلشََيطَاانِلرََجِۦۦۦۦم', 'ءَعُۥۥذُبِللََهِمِنَلشََيطَاانِلرََجِۦۦۦۦم'],
  basmalah: ['بِسمِللَااهِررَحمَاانِررَحِۦۦۦۦم', 'بِسمِللَااهِررَحمَاانِررَحِۦۦۦۦم'],
};

const SYMBOL_MS = 60;
const HOP_MS = 250;
const WINDOW_MS = 3000;

/**
 * A pretend listener: `say` lays symbols down 60 ms apart, `pause` leaves a gap, `events` returns
 * the model's results every 250 ms up to the current time, each holding the symbols of its last 2.5 s.
 */
class Mic {
  private t = 500;
  private nextEnd = 1000;
  private readonly heard: HeardSymbol[] = [];

  /** Say whole forms back to back (several words run together, as in recitation). */
  say(...forms: string[]): this {
    for (const form of forms) {
      for (const s of form) {
        this.heard.push({ s, p: 1, tMs: this.t });
        this.t += SYMBOL_MS;
      }
    }
    return this;
  }

  /** Say these words of `words` in their middle-of-ayah form. */
  sayWords(words: readonly ExpectedWord[], indices: number[]): this {
    return this.say(...indices.map((i) => words[i]!.mid));
  }

  pause(ms = 800): this {
    this.t += ms;
    return this;
  }

  /** The last symbol's time. */
  get lastMs(): number {
    return this.heard[this.heard.length - 1]!.tMs;
  }

  event(windowEndMs: number): SymbolEvent {
    const windowStartMs = Math.max(0, windowEndMs - WINDOW_MS);
    return {
      windowStartMs,
      windowEndMs,
      emittedMs: windowEndMs,
      symbols: this.heard.filter((h) => h.tMs >= windowStartMs && h.tMs <= windowEndMs),
    };
  }

  /** Every 250 ms result up to now. */
  events(): SymbolEvent[] {
    const out: SymbolEvent[] = [];
    while (this.nextEnd <= this.t) {
      out.push(this.event(this.nextEnd));
      this.nextEnd += HOP_MS;
    }
    return out;
  }
}

/** Push everything the mic has produced so far; every snapshot along the way. */
function run(tracker: Tracker, mic: Mic): TrackerSnapshot[] {
  return mic.events().map((e) => tracker.push(e));
}

const ambers = (snaps: TrackerSnapshot[]) => snaps.filter((s) => s.retry).length;
const saidAll = (n: number) => Array.from({ length: n }, () => 'said');

describe('createTracker', () => {
  it('says each word in order', () => {
    const tracker = createTracker(FATIHA, null);
    const snaps = run(tracker, new Mic().sayWords(FATIHA, [0, 1, 2, 3, 4, 5, 6, 7, 8]).pause(1500));
    const end = tracker.snapshot();
    expect(end.states).toEqual(saidAll(9));
    expect(end.cursor).toBe(9);
    expect(end.slipped).toEqual(Array(9).fill(false));
    expect(ambers(snaps)).toBe(0);
    // Words light up while the recitation is still going, not only at the end.
    expect(snaps.some((s) => s.cursor > 0 && s.cursor < 9)).toBe(true);
    expect(end.lastSaidEndMs).not.toBeNull();
  });

  it('notes a long pause before a word, in audio time (pausedBefore)', () => {
    const tracker = createTracker(FATIHA, null);
    run(tracker, new Mic().sayWords(FATIHA, [0, 1]).pause(KNOT_MS + 400).sayWords(FATIHA, [2, 3]).pause(1500));
    const end = tracker.snapshot();
    expect(end.states.slice(0, 4)).toEqual(saidAll(4));
    expect(end.pausedBefore.slice(0, 4)).toEqual([false, false, true, false]);
  });

  it('a short pause is not noted, and the first word never is (pausedBefore)', () => {
    const tracker = createTracker(FATIHA, null);
    run(tracker, new Mic().pause(KNOT_MS + 400).sayWords(FATIHA, [0]).pause(800).sayWords(FATIHA, [1, 2]).pause(1500));
    expect(tracker.snapshot().pausedBefore.slice(0, 3)).toEqual([false, false, false]);
  });

  it('stop form at a pause is not a mistake', () => {
    // سِنَتُ stopped on is سِنَه: too far from the middle form to pass as it.
    const tracker = createTracker(KURSI, null);
    const mic = new Mic().sayWords(KURSI, [0, 1, 2, 3, 4, 5, 6, 7, 8]).say(KURSI[9]!.stop).pause(900);
    const snaps = run(tracker, mic.sayWords(KURSI, [10, 11]).pause(1500));
    expect(tracker.snapshot().states).toEqual(saidAll(12));
    expect(ambers(snaps)).toBe(0);
  });

  it('start form after a pause is not a mistake', () => {
    // Beginning again at وَلَا drops the joined ووو.
    const tracker = createTracker(KURSI, null);
    const mic = new Mic().sayWords(KURSI, [0, 1, 2, 3, 4, 5, 6, 7, 8]).say(KURSI[9]!.stop).pause(900);
    const snaps = run(tracker, mic.say(KURSI[10]!.start, KURSI[11]!.mid).pause(1500));
    expect(tracker.snapshot().states).toEqual(saidAll(12));
    expect(tracker.snapshot().slipped).toEqual(Array(12).fill(false));
    expect(ambers(snaps)).toBe(0);
  });

  it('wrong word goes amber only after two pushes', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().say('مَاالِكِ', 'يَومِ');
    const allStable = mic.lastMs + STABLE_LAG_MS + 400;
    const first = tracker.push(mic.event(allStable));
    expect(first.retry).toBe(false);
    const second = tracker.push(mic.event(allStable + HOP_MS));
    expect(second.retry).toBe(true);
    expect(second.cursor).toBe(0);
    expect(second.states[0]).toBe('pending');
  });

  it('amber then said right counts a slip', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().say('مَاالِكِ', 'يَومِ').pause(1500);
    run(tracker, mic);
    expect(tracker.snapshot().retry).toBe(true);
    run(tracker, mic.sayWords(FATIHA, [0, 1, 2]).pause(1500));
    const end = tracker.snapshot();
    expect(end.states.slice(0, 3)).toEqual(saidAll(3));
    expect(end.slipped.slice(0, 3)).toEqual([true, false, false]);
    expect(end.retry).toBe(false);
  });

  it('skipped word goes amber and waits', () => {
    const tracker = createTracker(FATIHA, null);
    run(tracker, new Mic().sayWords(FATIHA, [0, 2, 3]).pause(1500));
    const end = tracker.snapshot();
    expect(end.cursor).toBe(1);
    expect(end.retry).toBe(true);
    expect(end.states.slice(0, 4)).toEqual(['said', 'pending', 'pending', 'pending']);
  });

  it('after a skip, saying the missing word credits up to 3 words already said', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().sayWords(FATIHA, [0, 2, 3, 4]).pause(900);
    run(tracker, mic);
    expect(tracker.snapshot().cursor).toBe(1);
    run(tracker, mic.sayWords(FATIHA, [1]).pause(900));
    const credited = tracker.snapshot();
    expect(credited.states.slice(0, 6)).toEqual([...saidAll(5), 'pending']);
    expect(credited.cursor).toBe(5);
    expect(credited.retry).toBe(false);
    expect(credited.slipped.slice(0, 5)).toEqual([false, true, false, false, false]);
    run(tracker, mic.sayWords(FATIHA, [5]).pause(1500));
    expect(tracker.snapshot().cursor).toBe(6);
  });

  it('a fourth word said ahead is credited too, never amber', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().sayWords(FATIHA, [0, 2, 3, 4, 5]).pause(900);
    run(tracker, mic);
    expect(tracker.snapshot().cursor).toBe(1);
    const snaps = run(tracker, mic.sayWords(FATIHA, [1]).pause(1500));
    const end = tracker.snapshot();
    expect(end.states.slice(0, 7)).toEqual([...saidAll(6), 'pending']);
    expect(end.cursor).toBe(6);
    expect(end.retry).toBe(false);
    expect(end.slipped.slice(0, 7)).toEqual([false, true, false, false, false, false, false]);
    expect(snaps[snaps.length - 1]!.retry).toBe(false);
  });

  it('a lone word said ahead, then the skipped word: amber, then all said with one slip', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().sayWords(FATIHA, [0, 1, 2, 3]).pause(900).sayWords(FATIHA, [5]).pause(1500);
    const snaps = run(tracker, mic);
    expect(ambers(snaps)).toBeGreaterThan(0);
    expect(tracker.snapshot().cursor).toBe(4);
    run(tracker, mic.sayWords(FATIHA, [4, 5, 6, 7]).pause(1500));
    const end = tracker.snapshot();
    expect(end.states.slice(0, 8)).toEqual(saidAll(8));
    expect(end.retry).toBe(false);
    expect(end.slipped.slice(0, 8)).toEqual([false, false, false, false, true, false, false, false]);
  });

  it('a lone word said ahead, then the skipped word alone, lights it', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().sayWords(FATIHA, [0, 1, 2, 3]).pause(900).sayWords(FATIHA, [6]).pause(1500);
    run(tracker, mic.sayWords(FATIHA, [4]).pause(1500));
    expect(tracker.snapshot().states[4]).toBe('said');
    expect(tracker.snapshot().slipped[4]).toBe(true);
    run(tracker, mic.sayWords(FATIHA, [5]).pause(1500));
    const end = tracker.snapshot();
    expect(end.states.slice(0, 6)).toEqual(saidAll(6));
    expect(end.retry).toBe(false);
  });

  it.each([
    [6, 600],
    [6, 400],
    [5, 400],
  ])('a lone word %i said ahead, then going back after only %i ms: all said, one slip', (lone, gap) => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().sayWords(FATIHA, [0, 1, 2, 3]).pause(900).sayWords(FATIHA, [lone]).pause(gap);
    const snaps = run(tracker, mic.sayWords(FATIHA, [4, 5, 6, 7]).pause(1500));
    expect(ambers(snaps)).toBeGreaterThan(0);
    const end = tracker.snapshot();
    expect(end.states.slice(0, 8)).toEqual(saidAll(8));
    expect(end.retry).toBe(false);
    expect(end.slipped.slice(0, 8)).toEqual([false, false, false, false, true, false, false, false]);
  });

  it('a word cut off near its beginning before a short pause is held, never amber', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().sayWords(FATIHA, [0, 1, 2, 3]).say(FATIHA[4]!.mid.slice(0, 5)).pause(500);
    const snaps = run(tracker, mic.sayWords(FATIHA, [4, 5]).pause(1500));
    expect(ambers(snaps)).toBe(0);
    expect(tracker.snapshot().states.slice(0, 6)).toEqual(saidAll(6));
    expect(tracker.snapshot().slipped.slice(0, 6)).toEqual(Array(6).fill(false));
  });

  it('a wrong last word still goes amber when "aameen" follows', () => {
    const tracker = createTracker(IKHLAS, null);
    run(tracker, new Mic().sayWords(IKHLAS, [0, 1, 2]).say('مَاالِكِ', 'ءَامِۦن').pause(3000));
    expect(tracker.snapshot().cursor).toBe(3);
    expect(tracker.snapshot().retry).toBe(true);
  });

  it('a long wrong recitation still goes amber', () => {
    const tracker = createTracker(IKHLAS, null);
    const nas = ['قُل', 'ءَعُۥۥذُ', 'بِرَببِ', 'ننَااسِ', 'مَلِكِ', 'ننَااسِ', 'ءِلَااهِ', 'ننَااس'];
    const mic = new Mic().sayWords(IKHLAS, [0, 1, 2]).say('مَاالِكِ');
    for (let i = 0; i < 10; i++) mic.say(...nas.slice(0, 2));
    run(tracker, mic.pause(3000));
    expect(tracker.snapshot().cursor).toBe(3);
    expect(tracker.snapshot().retry).toBe(true);
  });

  it('ibtida two words back changes nothing', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().sayWords(FATIHA, [0, 1, 2, 3, 4]).pause(900);
    let snaps = run(tracker, mic);
    expect(tracker.snapshot().cursor).toBe(5);
    snaps = snaps.concat(run(tracker, mic.say(FATIHA[3]!.start).sayWords(FATIHA, [4, 5, 6]).pause(1500)));
    const end = tracker.snapshot();
    expect(end.states.slice(0, 7)).toEqual(saidAll(7));
    expect(end.cursor).toBe(7);
    expect(end.slipped).toEqual(Array(9).fill(false));
    expect(ambers(snaps)).toBe(0);
  });

  it('ibtida from the ayah start', () => {
    const tracker = createTracker(KURSI, null);
    const mic = new Mic().sayWords(KURSI, [0, 1, 2, 3, 4, 5, 6, 7, 8]).pause(900);
    let snaps = run(tracker, mic);
    expect(tracker.snapshot().cursor).toBe(9);
    snaps = snaps.concat(run(tracker, mic.sayWords(KURSI, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).pause(1500)));
    const end = tracker.snapshot();
    expect(end.states.slice(0, 11)).toEqual(saidAll(11));
    expect(end.cursor).toBe(11);
    expect(end.slipped).toEqual(Array(12).fill(false));
    expect(ambers(snaps)).toBe(0);
  });

  it('istiadha and basmalah before word 1 are ignored', () => {
    const tracker = createTracker(IKHLAS, OPENERS);
    const mic = new Mic().say(OPENERS.istiadha[0]!).pause(900).say(OPENERS.basmalah[0]!).pause(900);
    const snaps = run(tracker, mic.sayWords(IKHLAS, [0, 1, 2, 3]).pause(1500));
    expect(tracker.snapshot().states).toEqual(saidAll(4));
    expect(ambers(snaps)).toBe(0);
  });

  it.each([
    ["half an isti'adha", OPENERS.istiadha[0]!.slice(0, 8)],
    ['a few symbols of it', OPENERS.istiadha[0]!.slice(0, 4)],
    ['"bismillah" alone', OPENERS.basmalah[0]!.slice(0, 10)],
  ])('%s, then a pause and the passage: no amber, every word said', (_, begun) => {
    const tracker = createTracker(IKHLAS, OPENERS);
    const snaps = run(tracker, new Mic().say(begun).pause(900).sayWords(IKHLAS, [0, 1, 2, 3]).pause(1500));
    expect(tracker.snapshot().states).toEqual(saidAll(4));
    expect(tracker.snapshot().slipped).toEqual(Array(4).fill(false));
    expect(ambers(snaps)).toBe(0);
  });

  it('basmalah is tracked when the passage starts at 1:1', () => {
    const words = [...BASMALAH, ...FATIHA.slice(0, 4)];
    const tracker = createTracker(words, OPENERS, { firstIsBasmalah: true });
    const mic = new Mic().sayWords(BASMALAH, [0, 1, 2, 3]).pause(900);
    run(tracker, mic);
    expect(tracker.snapshot().states.slice(0, 4)).toEqual(saidAll(4));
    run(tracker, mic.sayWords(FATIHA, [0, 1, 2, 3]).pause(1500));
    expect(tracker.snapshot().states).toEqual(saidAll(8));
  });

  it.each([0, 400])('the last word lights when "aameen" follows %i ms after it', (gap) => {
    const tracker = createTracker(FATIHA, null);
    const snaps = run(tracker, new Mic().sayWords(FATIHA, [0, 1, 2, 3, 4, 5, 6, 7, 8]).pause(gap).say('ءَامِۦن').pause(1500));
    expect(tracker.snapshot().states).toEqual(saidAll(9));
    expect(ambers(snaps)).toBe(0);
  });

  it('reciting on past the end of the passage still lights the last word', () => {
    const tracker = createTracker(IKHLAS, null);
    const snaps = run(tracker, new Mic().sayWords(IKHLAS, [0, 1, 2, 3]).sayWords(FATIHA, [0, 1, 2, 3, 4]).pause(1500));
    expect(tracker.snapshot().states).toEqual(saidAll(4));
    expect(ambers(snaps)).toBe(0);
  });

  it('no amber from a trailing partial word', () => {
    const tracker = createTracker(FATIHA, null);
    const half = FATIHA[1]!.mid.slice(0, 4);
    const snaps = run(tracker, new Mic().sayWords(FATIHA, [0]).say(half).pause(8000));
    expect(ambers(snaps)).toBe(0);
    expect(tracker.snapshot().cursor).toBe(1);
    expect(tracker.snapshot().states[1]).toBe('pending');
  });

  it('silence emits nothing', () => {
    const tracker = createTracker(FATIHA, OPENERS);
    const before = tracker.snapshot();
    const snaps = run(tracker, new Mic().pause(10000));
    expect(snaps.length).toBeGreaterThan(30);
    for (const s of snaps) expect(s).toEqual(before);
    expect(before).toEqual({
      cursor: 0,
      states: Array(9).fill('pending'),
      retry: false,
      slipped: Array(9).fill(false),
      pausedBefore: Array(9).fill(false),
      corrected: Array(9).fill(false),
      lastSaidEndMs: null,
      tries: 0,
      correcting: false,
    });
  });

  it('help shows the word as helped, not slipped', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().say('مَاالِكِ', 'يَومِ').pause(1500);
    run(tracker, mic);
    expect(tracker.snapshot().retry).toBe(true);
    const helped = tracker.help();
    expect(helped.states[0]).toBe('helped');
    expect(helped.slipped[0]).toBe(false);
    expect(helped.retry).toBe(false);
    expect(helped.cursor).toBe(1);
    run(tracker, mic.sayWords(FATIHA, [1, 2]).pause(1500));
    expect(tracker.snapshot().states.slice(0, 3)).toEqual(['helped', 'said', 'said']);
    expect(tracker.snapshot().slipped.slice(0, 3)).toEqual([false, false, false]);
  });

  it('one wrong attempt is one try, however many wrong words it holds', () => {
    const tracker = createTracker(FATIHA, null);
    run(tracker, new Mic().say('مَاالِكِ', 'يَومِ').pause(1500));
    expect(tracker.snapshot()).toMatchObject({ retry: true, tries: 1, correcting: false });
  });

  it('the reciter corrects after three wrong tries; the word said then counts as helped', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic();
    for (let i = 1; i <= 2; i++) {
      run(tracker, mic.say('مَاالِكِ', 'يَومِ').pause(1500));
      expect(tracker.snapshot()).toMatchObject({ tries: i, correcting: false });
    }
    run(tracker, mic.say('مَاالِكِ', 'يَومِ').pause(1500));
    expect(tracker.snapshot()).toMatchObject({ cursor: 0, tries: 3, correcting: true, retry: true });
    run(tracker, mic.sayWords(FATIHA, [0, 1]).pause(1500));
    const end = tracker.snapshot();
    expect(end.states.slice(0, 2)).toEqual(['helped', 'said']);
    expect(end).toMatchObject({ cursor: 2, tries: 0, correcting: false, retry: false });
  });

  it('two wrong tries, then said right: said with a slip, no correction', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic();
    run(tracker, mic.say('مَاالِكِ', 'يَومِ').pause(1500));
    run(tracker, mic.say('مَاالِكِ', 'يَومِ').pause(1500));
    expect(tracker.snapshot()).toMatchObject({ tries: 2, correcting: false });
    run(tracker, mic.sayWords(FATIHA, [0]).pause(1500));
    const end = tracker.snapshot();
    expect(end.states[0]).toBe('said');
    expect(end.slipped[0]).toBe(true);
    expect(end.tries).toBe(0);
  });

  it('help clears the tries', () => {
    const tracker = createTracker(FATIHA, null);
    run(tracker, new Mic().say('مَاالِكِ', 'يَومِ').pause(1500));
    expect(tracker.help()).toMatchObject({ tries: 0, correcting: false });
  });

  it('symbols inside the stable lag are not used yet', () => {
    const tracker = createTracker(FATIHA, null);
    const mic = new Mic().sayWords(FATIHA, [0, 1]);
    const firstMs = mic.lastMs - (FATIHA[0]!.mid.length + FATIHA[1]!.mid.length - 1) * SYMBOL_MS;
    // Every symbol is inside the last STABLE_LAG_MS of this window: none may be used.
    const early = mic.event(firstMs + STABLE_LAG_MS - 1);
    expect(early.symbols.length).toBeGreaterThan(0);
    expect(tracker.push(early).cursor).toBe(0);
    // Once the window has moved on, the same symbols are used.
    tracker.push(mic.event(mic.lastMs + STABLE_LAG_MS + 1000));
    expect(tracker.snapshot().cursor).toBe(2);
  });
});
