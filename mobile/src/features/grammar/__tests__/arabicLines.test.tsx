import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { NATURAL_LINE } from '../arabicFace';
import { DrillPage, ExamplePage, FinishPage, TeachPage, WordsPage } from '../ChapterPages';
import { EndingFall } from '../EndingFall';
import { ListenPage } from '../Listen';
import { LookPage } from '../LookPage';
import { NoteBody } from '../NoteSheet';
import { NoticePage } from '../NoticePage';
import { lessonPages, type LessonPage } from '../pages';

jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));

type Node = { type: string; props: { style?: unknown }; parent: Node | null };

/** The face's own line height as a multiple of its size, or 0 for a face that is not Arabic. */
const natural = (family: unknown) => (NATURAL_LINE as Record<string, number>)[String(family)] ?? 0;

/** A text's own style. One without any takes its parent's, and the parent is checked in its own right. */
const styleOf = (node: Node) => (StyleSheet.flatten(node.props.style as never) ?? {}) as { fontFamily?: string; fontSize?: number; lineHeight?: number };

/** Every piece of text on the screen. */
const texts = () => (screen.root?.queryAll((n) => n.type === 'Text') ?? []) as unknown as Node[];

/**
 * iOS cuts the top off a line shorter than its tallest font's own line. So every piece of text in an
 * Arabic face needs a line that tall, and so does any English text with Arabic set inside it.
 */
function shortLines(): string[] {
  const bad: string[] = [];
  for (const node of texts()) {
    const style = styleOf(node);
    const need = natural(style.fontFamily) * (style.fontSize ?? 0);
    if (need === 0) continue;
    // The line that counts is the outermost text's: inner text is laid out inside it.
    let outer = node;
    for (let p = node.parent; p; p = p.parent) if (p.type === 'Text') outer = p;
    const line = styleOf(outer).lineHeight ?? 0;
    if (line < need) bad.push(`${style.fontFamily} ${style.fontSize}: line ${line}, needs ${need.toFixed(1)}`);
  }
  return bad;
}

const page = (waypointId: string, p: LessonPage, all: LessonPage[]) => {
  if (p.kind === 'teach') return <TeachPage text={p.text} n={p.n} />;
  if (p.kind === 'look') return <LookPage words={p.words} n={p.n} of={p.of} waypointId={waypointId} />;
  if (p.kind === 'notice') return <NoticePage notice={p.notice} onNext={jest.fn()} />;
  if (p.kind === 'note') return <NoteBody waypointId={waypointId} focus={0} />;
  if (p.kind === 'ending') return <EndingFall />;
  if (p.kind === 'words') return <WordsPage words={p.words} />;
  if (p.kind === 'listen') return <ListenPage rounds={p.rounds} onNext={jest.fn()} />;
  if (p.kind === 'example') return <ExamplePage example={p.example} n={p.n} of={all.filter((x) => x.kind === 'example').length} />;
  if (p.kind === 'drill') return <DrillPage drill={p.drill} n={p.n} of={p.of} onNext={jest.fn()} />;
  if (p.kind === 'finish') return <FinishPage waypointId={waypointId} done={false} onDone={jest.fn()} onBack={jest.fn()} />;
  return null;
};

// One step or more from each level, chosen to cover every kind of page, lone marks above and below
// the line, the long word cards and questions with Arabic inside the English.
describe.each(['g-03', 'g-09', 'b1-03', 'b1-04a', 'b1-04b', 'b1-06', 'b2-05', 'b2-23', 'b3-09'])('the Arabic on the pages of %s', (waypointId) => {
  it('never sits in a line shorter than its face, so nothing is cut off', async () => {
    const pages = lessonPages(waypointId);
    let arabic = 0;
    for (const p of pages) {
      const view = page(waypointId, p, pages);
      if (!view) continue;
      const shown = await render(view);
      if (p.kind === 'drill') {
        // The answer brings up the explanation, which may hold Arabic too.
        await fireEvent.press(screen.getByTestId(`drill-option-${p.drill.answer}`));
      }
      // Looking at the words brings up what they share, which holds Arabic too.
      if (p.kind === 'notice') await fireEvent.press(screen.getByTestId('notice-middle'));
      expect(shortLines()).toEqual([]);
      arabic += texts().filter(
        (n) => natural(styleOf(n).fontFamily) > 0,
      ).length;
      await shown.unmount();
    }
    expect(arabic).toBeGreaterThan(0);
    // It draws every page of a rung, which takes longer than the usual limit on a busy machine.
  }, 30_000);
});
