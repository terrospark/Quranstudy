// The app has no Node typings, so describe the two things this test needs from Node.
declare const __dirname: string;
const { readFileSync } = jest.requireActual<{ readFileSync: (path: string, enc: 'utf8') => string }>('fs');
const root = `${__dirname}/../../../../..`;

const PAGES: [string, string][] = [
  ['privacy', 'docs/PRIVACY.md'],
  ['terms', 'docs/store/terms-of-service.md'],
  ['support', 'docs/store/support.md'],
  ['delete-account', 'docs/store/delete-account.md'],
];

const text = (html: string) =>
  html
    .replace(/^[\s\S]*<main>|<\/main>[\s\S]*$/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .split('\n')
    .filter(Boolean);
const plain = (md: string) =>
  md
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n')
    .map((l) => l.trim().replace(/^(#{1,2}|-) /, ''))
    .filter(Boolean);

describe.each(PAGES)('public page /%s/', (page, source) => {
  const md = readFileSync(`${root}/${source}`, 'utf8');
  it('says what its document says (run node scripts/gen-legal-pages.mjs after editing the docs)', () => {
    expect(text(readFileSync(`${root}/mobile/public/${page}/index.html`, 'utf8'))).toEqual(plain(md));
  });
  it('has no draft marks or blanks left to fill', () => {
    expect(md).not.toMatch(/DRAFT|\[[^\]]*\]/);
  });
});
