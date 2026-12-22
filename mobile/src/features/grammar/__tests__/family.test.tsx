import { fireEvent, render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { CHAPTERS } from '../chapters';
import { unmarked } from '../content/check';
import { FAMILIES, familyOf, taughtMeaning } from '../family';
import { FamilyPage } from '../FamilyPage';
import { lessonPages } from '../pages';
import { clipFor } from '../voice';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn() } }));
const mockSpeak = jest.fn();
jest.mock('../speak', () => ({ speak: (clip: number) => mockSpeak(clip), warm: jest.fn(), stopSpeaking: jest.fn() }));

const order = CHAPTERS.map((c) => c.id);
const letters = (ar: string) => ar.replace(/[\u064b-\u0652\u0670]/g, '');

describe('the word families', () => {
  it.each(Object.entries(FAMILIES))('%s holds only words a rung up to it has taught, the last of them its own', (id, family) => {
    const taughtOn = family.words.map((w) => CHAPTERS.find((c) => !c.id.startsWith('g-') && c.words.some((x) => x.ar === w.ar))?.id);
    expect(taughtOn).not.toContain(undefined);
    for (const rung of taughtOn) expect(order.indexOf(rung!)).toBeLessThanOrEqual(order.indexOf(id));
    expect(taughtOn).toContain(id);
  });

  it.each(Object.entries(FAMILIES))('%s: every word carries the root in order, is vowelled, can be heard, and has a meaning of its own', (_, family) => {
    const root = family.root.split(' ');
    expect(root).toHaveLength(3);
    for (const w of family.words) {
      let at = 0;
      for (const ch of letters(w.ar)) if (ch === root[at]) at += 1;
      expect([w.ar, at]).toEqual([w.ar, 3]);
      expect([w.ar, unmarked(w.ar).length]).toEqual([w.ar, 0]);
      expect([w.ar, clipFor(w.ar) !== null]).toEqual([w.ar, true]);
    }
    const meanings = family.words.map((w) => taughtMeaning(w.ar));
    expect(new Set(meanings).size).toBe(family.words.length);
  });

  it('asks for every word once, whatever the visit', () => {
    for (const id of Object.keys(FAMILIES))
      for (const visit of [0, 1, 9]) {
        const f = familyOf(id, visit)!;
        expect(f.words).toHaveLength(FAMILIES[id].words.length);
        expect([...f.asks].sort()).toEqual(f.words.map((_, i) => i));
      }
    expect(familyOf('b1-02')).toBeNull();
  });

  it('comes after the examples of its rung, and on no other', () => {
    const kinds = lessonPages('b3-22').map((p) => p.kind);
    expect(kinds.indexOf('family')).toBeGreaterThan(kinds.lastIndexOf('example'));
    expect(kinds.indexOf('family')).toBeLessThan(kinds.indexOf('finish'));
    expect(lessonPages('b3-21').map((p) => p.kind)).not.toContain('family');
  });
});

describe('FamilyPage', () => {
  const family = familyOf('b3-22')!;
  beforeEach(() => mockSpeak.mockClear());

  it('answers another pick with what that word says, and goes on asking', async () => {
    await render(<FamilyPage family={family} onNext={jest.fn()} />);
    const asked = family.asks[0];
    const wrong = family.asks[1];
    expect(screen.getByTestId('family-ask')).toHaveTextContent(copy.familyAsk(family.words[asked].en));
    await fireEvent.press(screen.getByTestId(`family-word-${wrong}`));
    expect(screen.getByTestId('family-other')).toHaveTextContent(`${copy.familyOther(family.words[wrong].en)} ${family.words[wrong].note}`);
    expect(screen.queryByTestId(`family-meaning-${wrong}`)).toBeNull();
    expect(screen.getByTestId('family-ask')).toHaveTextContent(copy.familyAsk(family.words[asked].en));
    expect(mockSpeak).toHaveBeenCalledWith(clipFor(family.words[wrong].ar));
  });

  it('keeps each word found with its meaning, and opens the way on when all are home', async () => {
    const onNext = jest.fn();
    await render(<FamilyPage family={family} onNext={onNext} />);
    for (const i of family.asks) {
      expect(screen.queryByTestId('family-next')).toBeNull();
      await fireEvent.press(screen.getByTestId(`family-word-${i}`));
      expect(screen.getByTestId(`family-meaning-${i}`)).toHaveTextContent(family.words[i].en);
    }
    expect(screen.getByTestId('family-ask')).toHaveTextContent(copy.familyWhole);
    await fireEvent.press(screen.getByTestId('family-next'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
