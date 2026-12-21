import { HISN } from '../hisn.generated';
import { chapterById, chapterTitleEn } from '../logic';
import { searchChapters } from '../search';
import type { HisnChapter } from '../types';

const ids = (chs: readonly (HisnChapter | { chapter: HisnChapter })[]) => chs.map((c) => ('chapter' in c ? c.chapter.id : c.id));

it('an empty query gives all 132 chapters in book order', () => {
  expect(ids(searchChapters(HISN, ''))).toEqual(ids([...HISN]));
  expect(searchChapters(HISN, '   ')).toHaveLength(132);
});

it('"sleep" finds the adhkar before sleeping (chapter 28)', () => {
  expect(ids(searchChapters(HISN, 'sleep'))).toContain(28);
});

it('English matching ignores case and extra spaces', () => {
  const found = searchChapters(HISN, '  BEFORE   Sleeping ');
  expect(ids(found.filter((m) => m.field === 'title'))).toEqual([28]);
});

it('an Arabic title typed without harakat finds its chapter', () => {
  const ch = chapterById(2)!; // دعاء ُلبْس الثوب, written with harakat in the book
  expect(ch.titleAr).toMatch(/[ً-ْ]/);
  const bare = ch.titleAr.replace(/[ً-ْ]/g, '');
  expect(ids(searchChapters(HISN, bare))).toContain(2);
});

it('Arabic matching ignores spacing and hamza forms', () => {
  // أذكار النوم, typed without the hamza and the space
  expect(ids(searchChapters(HISN, 'اذكارالنوم'))).toContain(28);
});

it('keeps book order and does not touch its input', () => {
  const input = [...HISN].reverse();
  const before = ids(input);
  const found = searchChapters(input, 'clothes');
  expect(ids(input)).toEqual(before);
  expect(found.length).toBeGreaterThan(1);
  // The order it was given within each kind of match, not resorted.
  for (const field of ['title', 'meaning', 'translit', 'source', 'arabic'] as const) {
    const group = ids(found.filter((m) => m.field === field));
    expect(group).toEqual(before.filter((id) => group.includes(id)));
  }
  // An empty query hands back a copy, never the array itself.
  expect(searchChapters(input, '')).not.toBe(input);
});

it('a query that matches nothing gives nothing', () => {
  expect(searchChapters(HISN, 'zzqx')).toEqual([]);
  expect(searchChapters(HISN, 'ظظظظ')).toEqual([]);
  expect(searchChapters(HISN, 'qzxjvq')).toEqual([]);
});

it('a query of harakat alone matches nothing rather than everything', () => {
  expect(searchChapters(HISN, 'َ')).toEqual([]);
});

it('English titles start with a capital, as the book sets them', () => {
  expect(chapterTitleEn(chapterById(1)!)).toBe('Supplications for when you wake up');
  expect(chapterTitleEn(chapterById(28)!)).toBe('What to say before sleeping');
});

describe('Arabic typed on an Urdu or Persian keyboard', () => {
  const byTitle = (t: string) => HISN.find((c) => c.titleAr === t)!.id;

  it('reads keheh \u06A9 as kaf', () => {
    expect(ids(searchChapters(HISN, 'اذ\u06A9ار النوم'))).toContain(28);
  });

  it('reads Farsi yeh \u06CC as yeh', () => {
    expect(ids(searchChapters(HISN, 'ما \u06CCقول اذا وضع ثوبه'))).toContain(byTitle('ما يقول إذا وضع ثوبه'));
  });

  it('reads heh goal \u06C1, heh doachashmee \u06BE and heh with yeh above \u06C0 as heh', () => {
    // Mid-word, so a heh that were simply dropped would not match.
    const id = byTitle('دعاء الذهاب إلى المسجد');
    for (const heh of ['\u06C1', '\u06BE', '\u06C0']) expect(ids(searchChapters(HISN, `الذ${heh}اب`))).toContain(id);
  });

  it('finds nothing extra for a plain query: the map only adds Arabic letters', () => {
    expect(ids(searchChapters(HISN, 'اذ\u06A9ار النوم'))).toEqual(ids(searchChapters(HISN, 'اذكار النوم')));
  });
});

describe('searching what the adhkar say', () => {
  const first = (query: string, id: number) => searchChapters(HISN, query).find((m) => m.chapter.id === id);

  it('"forgive" finds more than the two chapters titled with it', () => {
    const found = searchChapters(HISN, 'forgive');
    expect(found.length).toBeGreaterThanOrEqual(20);
    expect(found.filter((m) => m.field === 'title').length).toBeLessThan(found.length);
  });

  it('puts title matches first, then meaning, transliteration, source and Arabic', () => {
    const rank = { title: 0, meaning: 1, translit: 2, source: 3, arabic: 4 };
    const fields = searchChapters(HISN, 'forgive').map((m) => rank[m.field]);
    expect(fields).toEqual([...fields].sort((a, b) => a - b));
    expect(searchChapters(HISN, 'forgive')[0]!.field).toBe('title');
  });

  it('"kursi" finds Ayat al-Kursi, in chapter 27 among others', () => {
    const found = searchChapters(HISN, 'kursi');
    expect(found.length).toBeGreaterThanOrEqual(1);
    expect(ids(found)).toContain(27);
  });

  it('transliteration ignores accents, ʿayn, hyphens and doubled vowels', () => {
    const plain = searchChapters(HISN, 'lillahil lathee');
    expect(plain.some((m) => m.field === 'translit')).toBe(true);
    expect(ids(searchChapters(HISN, 'Lillāhil-lathee'))).toEqual(ids(plain));
    expect(ids(searchChapters(HISN, 'lillahillathee'))).toEqual(ids(plain));
    expect(searchChapters(HISN, 'ahyana ba3da')).toEqual([]);
    expect(first('ahyana baada', 1)?.field).toBe('translit');
    expect(first('ahyana ba\u02BFda', 1)?.field).toBe('translit');
    expect(first('ahyaana', 1)?.field).toBe('translit');
  });

  it('finds an item by its source line', () => {
    const found = searchChapters(HISN, 'fathul-bari');
    expect(found.some((m) => m.field === 'source')).toBe(true);
    for (const m of found.filter((x) => x.field === 'source')) expect(m.snippet).toBeTruthy();
  });

  it('an Arabic query finds an item by its Arabic text, with no snippet', () => {
    const ch = chapterById(27)!;
    const part = ch.items.flatMap((i) => i.parts).find((p) => p.kind === 'text')!;
    // A few words from the middle of the dhikr, typed without harakat.
    const words = (part.kind === 'text' ? part.ar : '').replace(/[ً-ْٰ]/g, '').split(/\s+/);
    const query = words.slice(1, 4).join(' ');
    const m = first(query, 27);
    expect(m).toBeDefined();
    expect(m!.snippet).toBeUndefined();
    for (const x of searchChapters(HISN, query).filter((r) => r.field === 'arabic')) expect(x.snippet).toBeUndefined();
  });

  it('an English query never reads the Arabic text', () => {
    expect(searchChapters(HISN, 'forgive').every((m) => m.field !== 'arabic')).toBe(true);
  });

  it('a snippet is whole words from the English, about 60 characters, trimmed with an ellipsis', () => {
    const flat = (s: string) => s.replace(/\s+/g, ' ');
    const found = searchChapters(HISN, 'forgive').filter((m) => m.field === 'meaning');
    expect(found.length).toBeGreaterThan(0);
    for (const m of found) {
      const snip = m.snippet!;
      expect(snip.length).toBeLessThanOrEqual(100);
      const core = snip.replace(/^… /, '').replace(/ …$/, '');
      const texts = m.chapter.items.map((i) => flat(i.parts.map((p) => (p.kind === 'text' ? p.en : '')).join(' ')));
      const text = texts.find((t) => t.includes(core))!;
      expect(text).toBeDefined();
      const at = text.indexOf(core);
      // Cut on word boundaries: a space (or the edge) on both sides of the kept text.
      expect(at === 0 || text[at - 1] === ' ').toBe(true);
      expect(at + core.length === text.length || text[at + core.length] === ' ').toBe(true);
      expect(snip.startsWith('… ')).toBe(at > 0);
      expect(snip.endsWith(' …')).toBe(at + core.length < text.length);
      expect(snip.toLowerCase()).toContain('forgive');
    }
  });
});
