import { align, type AlignForm, type AlignInput, type AlignNode, type Segment } from '../align';

const node = (mid: string, more: AlignForm[] = [], entryCost = Infinity): AlignNode => ({
  forms: [{ text: mid, when: 'always' }, ...more],
  skipCost: mid.length / 2,
  entryCost,
  maxRatio: Infinity,
});

/** Three plain words, entered at the first. */
const words = () => [node('قُل', [], 0), node('هُوَ', [{ text: 'هُۥ', when: 'stop' }]), node('ءَحَدڇ', [{ text: 'حَدڇ', when: 'start' }])];

function run(text: string, over: Partial<AlignInput> = {}, pauseAt: number[] = []) {
  const pauses = Array.from({ length: text.length + 1 }, (_, i) => i === 0 || pauseAt.includes(i));
  return align({ text, pauses, nodes: words(), openEnd: false, junkCost: 1, junkMax: 2, ...over });
}

/** Segments as short strings: `0[قُل]`, `skip1`, `junk[م]`, `2~[ءَ]` (half said), `0^[قُ]` (begun, dropped), `tail[…]`. */
function show(text: string, path: Segment[]): string[] {
  return path.map((s) => {
    if (s.kind === 'skip') return `skip${s.node}`;
    const heard = text.slice(s.from, s.to);
    if (s.kind === 'junk' || s.kind === 'tail') return `${s.kind}[${heard}]`;
    if (s.kind === 'prefix') return `${s.node}^[${heard}]`;
    return `${s.node}${s.partial ? '~' : ''}[${heard}]`;
  });
}

describe('align', () => {
  it('splits a run of words at their boundaries', () => {
    const text = 'قُلهُوَءَحَدڇ';
    const result = run(text)!;
    expect(show(text, result.path)).toEqual(['0[قُل]', '1[هُوَ]', '2[ءَحَدڇ]']);
    expect(result.cost).toBe(0);
  });

  it('skips a word that was left out', () => {
    const text = 'قُلءَحَدڇ';
    expect(show(text, run(text)!.path)).toEqual(['0[قُل]', 'skip1', '2[ءَحَدڇ]']);
  });

  it('keeps a garbled word as the word, not a skip', () => {
    const text = 'قُلهُمءَحَدڇ';
    expect(show(text, run(text)!.path)).toEqual(['0[قُل]', '1[هُم]', '2[ءَحَدڇ]']);
  });

  it('allows the stop form only before a pause', () => {
    const text = 'قُلهُۥ';
    const before = run(text, {}, [text.length])!; // silence after it
    expect(before.cost).toBe(0);
    const glued = 'قُلهُۥءَحَدڇ';
    expect(run(glued)!.cost).toBeGreaterThan(0);
  });

  it('allows the start form only after a pause', () => {
    const text = 'قُلهُوَحَدڇ';
    expect(run(text)!.cost).toBeGreaterThan(0);
    expect(run(text, {}, [7])!.cost).toBe(0);
  });

  it('drops a stray symbol between pauses', () => {
    const text = 'قُلمهُوَ';
    expect(show(text, run(text, { junkCost: 0.5 }, [3, 4])!.path)).toEqual(['0[قُل]', 'junk[م]', '1[هُوَ]']);
    // Without the pauses round it, it is part of the word.
    expect(show(text, run(text, { junkCost: 0.5 })!.path)).toEqual(['0[قُل]', '1[مهُوَ]']);
  });

  it('leaves a half-said last word open', () => {
    const text = 'قُلهُوَءَ';
    expect(show(text, run(text, { openEnd: true })!.path)).toEqual(['0[قُل]', '1[هُوَ]', '2~[ءَ]']);
  });

  it('starts from whichever entry costs least', () => {
    const nodes = [node('قُل', [], 1), node('هُوَ', [], 1), node('ءَحَدڇ', [], 0)];
    const text = 'هُوَءَحَدڇ';
    const result = align({ text, pauses: Array(text.length + 1).fill(false), nodes, openEnd: false, junkCost: 1, junkMax: 2 })!;
    expect(show(text, result.path)).toEqual(['1[هُوَ]', '2[ءَحَدڇ]']);
    expect(result.cost).toBe(1);
  });

  it('lets a node be begun, dropped at a pause, and said again', () => {
    const nodes = [{ ...node('بِسمِللَااه', [], 0), skipCost: 0, prefixRatio: 0.25 }, ...words().map((w) => ({ ...w, entryCost: Infinity }))];
    const text = 'بِسمِقُلهُوَءَحَدڇ';
    const result = run(text, { nodes }, [5])!;
    expect(show(text, result.path)).toEqual(['0^[بِسمِ]', 'skip0', '1[قُل]', '2[هُوَ]', '3[ءَحَدڇ]']);
    // Without the pause the beginning is not dropped: it is a garbled word instead.
    expect(show(text, run(text, { nodes })!.path)).not.toContain('0^[بِسمِ]');
  });

  it('leaves what follows the last node to the tail, only when allowed', () => {
    const text = 'قُلهُوَءَحَدڇءَامِۦن';
    expect(show(text, run(text, { tailCost: 0.5 })!.path)).toEqual(['0[قُل]', '1[هُوَ]', '2[ءَحَدڇ]', 'tail[ءَامِۦن]']);
    expect(show(text, run(text)!.path).some((s) => s.startsWith('tail'))).toBe(false);
  });

  it('has nothing to align in an empty buffer', () => {
    expect(run('')).toBeNull();
  });
});
