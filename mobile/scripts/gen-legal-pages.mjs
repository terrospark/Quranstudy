// Writes the public legal and support pages (public/<name>/index.html) from the docs, so the stores,
// the app and the website all show the same words. The web app's .htaccess serves real folders as they are.
// Run from mobile/: node scripts/gen-legal-pages.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const docs = resolve(here, '../../docs');
const publicDir = resolve(here, '../public');

export const PAGES = [
  { path: 'privacy', source: 'PRIVACY.md', nav: 'Privacy' },
  { path: 'terms', source: 'store/terms-of-service.md', nav: 'Terms' },
  { path: 'support', source: 'store/support.md', nav: 'Support' },
  { path: 'delete-account', source: 'store/delete-account.md', nav: 'Delete account' },
];

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const inline = (s) =>
  escape(s)
    .replace(/https:\/\/[^\s<)]*[^\s<).,]/g, (url) => `<a href="${url}">${url}</a>`)
    .replace(/[a-z0-9._-]+@[a-z0-9-]+(?:\.[a-z]+)+/gi, (mail) => `<a href="mailto:${mail}">${mail}</a>`);

export function markdownToHtml(source) {
  const out = [];
  let list = false;
  const closeList = () => {
    if (list) out.push('</ul>');
    list = false;
  };
  for (const raw of source.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('- ')) {
      if (!list) out.push('<ul>');
      list = true;
      out.push(`<li>${inline(line.slice(2))}</li>`);
      continue;
    }
    closeList();
    const heading = /^(#{1,2}) (.*)$/.exec(line);
    if (heading) out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    else out.push(`<p>${inline(line)}</p>`);
  }
  closeList();
  return out.join('\n');
}

export function renderPage(page, source) {
  const title = /^# (.*)$/m.exec(source)[1];
  const nav = PAGES.map((p) =>
    p.path === page.path ? `<span aria-current="page">${p.nav}</span>` : `<a href="/${p.path}/">${p.nav}</a>`,
  ).join('\n');
  return `<!doctype html>
<!-- Generated from docs/${page.source} by scripts/gen-legal-pages.mjs. Do not edit. -->
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0; background: #fff; color: #1d1d1b; font: 17px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
nav, main { max-width: 42rem; margin: 0 auto; padding: 1.25rem; }
nav { display: flex; flex-wrap: wrap; gap: .5rem 1.25rem; font-size: 1rem; }
nav a, nav span { padding: .5rem 0; }
h1 { font-size: 1.9rem; line-height: 1.2; margin: 0 0 1rem; }
h2 { font-size: 1.25rem; line-height: 1.3; margin: 2rem 0 .5rem; }
p, ul { margin: 0 0 .9rem; }
ul { padding-left: 1.25rem; }
a { color: #17603c; overflow-wrap: anywhere; }
@media (prefers-color-scheme: dark) { body { background: #0a0c10; color: #e8e6e1; } a { color: #9fd3b6; } }
</style>
</head>
<body>
<nav aria-label="Jariya pages">
${nav}
</nav>
<main>
${markdownToHtml(source)}
</main>
</body>
</html>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const page of PAGES) {
    mkdirSync(resolve(publicDir, page.path), { recursive: true });
    writeFileSync(resolve(publicDir, page.path, 'index.html'), renderPage(page, readFileSync(resolve(docs, page.source), 'utf8')));
  }
}
