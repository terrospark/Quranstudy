import { CREDITS_MD, PRIVACY_MD } from '../content';
import { parseMarkdown } from '../markdown';

// The app has no Node typings, so describe the two things this test needs from Node.
declare const __dirname: string;
const { readFileSync } = jest.requireActual<{ readFileSync: (path: string, enc: 'utf8') => string }>('fs');
const doc = (name: string) => readFileSync(`${__dirname}/../../../../../docs/${name}`, 'utf8');

describe('bundled legal text', () => {
  it('matches docs/PRIVACY.md (run node scripts/gen-content.mjs after editing the docs)', () => {
    expect(PRIVACY_MD).toBe(doc('PRIVACY.md'));
  });
  it('matches docs/CREDITS.md (run node scripts/gen-content.mjs after editing the docs)', () => {
    expect(CREDITS_MD).toBe(doc('CREDITS.md'));
  });
});

describe('parseMarkdown', () => {
  it('splits headings, list items and paragraphs, joining wrapped lines', () => {
    expect(parseMarkdown('<!-- c -->\n# Title\n\nHello\nworld\n\n## Part\n- a **b**\n  more\n- c')).toEqual([
      { kind: 'h1', text: 'Title' },
      { kind: 'p', text: 'Hello world' },
      { kind: 'h2', text: 'Part' },
      { kind: 'li', text: 'a b more' },
      { kind: 'li', text: 'c' },
    ]);
  });
});
