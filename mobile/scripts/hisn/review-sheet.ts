// Writes a review sheet for scripts/hisn/corrections.json: one row per correction, the source text
// around it before and after, why, and a box to tick. A qualified reviewer checks each row against a
// printed Hisn al-Muslim; the approved rows are then marked `approved: true` in corrections.json.
//
// Run from mobile/:
//   ../server/node_modules/.bin/tsx scripts/hisn/review-sheet.ts <snapshotDir> <out.html>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCorrections, type Correction } from './corrections';
import { cleanText, parseHisnFile } from './transform';

const [snapshotArg, outArg] = process.argv.slice(2);
if (!snapshotArg || !outArg) {
  console.error('usage: review-sheet.ts <snapshotDir> <out.html>');
  process.exit(1);
}
const dir = resolve(snapshotArg);
const here = dirname(fileURLToPath(import.meta.url));
const file = JSON.parse(readFileSync(join(here, 'corrections.json'), 'utf8')) as { corrections: Correction[] };
const errs = checkCorrections(file.corrections);
if (errs.length) {
  console.error(errs.join('\n'));
  process.exit(1);
}

// ---- the source fields, cleaned as the build cleans them ----
type Raw = { ID: number; ARABIC_TEXT?: string; Text?: string; TRANSLATED_TEXT?: string; LANGUAGE_ARABIC_TRANSLATED_TEXT?: string };
const read = (name: string) => parseHisnFile(readFileSync(join(dir, name), 'utf8'));
const indexName = ['husn_en.json', 'idx.json'].find((n) => existsSync(join(dir, n)))!;
const index = read(indexName) as { ID: number; TITLE: string }[];
const arTitles = new Map((read('husn_ar.json') as { ID: number; TITLE: string }[]).map((c) => [c.ID, cleanText(c.TITLE)]));
const fields = new Map<string, string>();
const titleEn = new Map<number, string>();
for (const c of index) {
  fields.set(`c${c.ID}:titleAr`, arTitles.get(c.ID) ?? '');
  fields.set(`c${c.ID}:titleEn`, cleanText(c.TITLE));
  titleEn.set(c.ID, cleanText(c.TITLE));
  for (const it of read(`${c.ID}.json`) as Raw[]) {
    const misplaced = it.TRANSLATED_TEXT === undefined;
    fields.set(`${it.ID}:ar`, cleanText(it.ARABIC_TEXT ?? it.Text ?? ''));
    fields.set(`${it.ID}:en`, cleanText((misplaced ? it.LANGUAGE_ARABIC_TRANSLATED_TEXT : it.TRANSLATED_TEXT) ?? ''));
    fields.set(`${it.ID}:translit`, misplaced ? '' : cleanText(it.LANGUAGE_ARABIC_TRANSLATED_TEXT ?? ''));
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const AROUND = 45;
const missing = new Set<string>();
/** The text around the first place `old` stands, with `mark` (old or new) highlighted. */
function inContext(text: string, old: string, mark: string, cls: string): string {
  const at = text.indexOf(old);
  if (at < 0) {
    missing.add(old);
    return `<mark class="${cls}">${esc(mark)}</mark>`;
  }
  // Cut at a space so no word is shown broken.
  let before = text.slice(Math.max(0, at - AROUND), at);
  if (at > AROUND && before.includes(' ')) before = before.slice(before.indexOf(' ') + 1);
  let after = text.slice(at + old.length, at + old.length + AROUND);
  if (at + old.length + AROUND < text.length && after.includes(' ')) after = after.slice(0, after.lastIndexOf(' '));
  const lead = at > AROUND ? '… ' : '';
  const tail = at + old.length + AROUND < text.length ? ' …' : '';
  return `${lead}${esc(before)}<mark class="${cls}">${esc(mark) || '∅'}</mark>${esc(after)}${tail}`;
}

const FIELD_NAME: Record<string, string> = {
  ar: 'Arabic',
  en: 'English',
  translit: 'Transliteration',
  titleAr: 'Chapter title (Arabic)',
  titleEn: 'Chapter title (English)',
};
const rows = file.corrections.map((c, i) => {
  const key = c.item !== undefined ? `${c.item}:${c.field}` : `c${c.chapter}:${c.field}`;
  const text = fields.get(key) ?? '';
  const arabic = c.field === 'ar' || c.field === 'titleAr';
  const long = c.old.length > 160;
  const before = long ? esc(c.old) : inContext(text, c.old, c.old, 'old');
  const after = long ? esc(c.new) : inContext(text, c.old, c.new, 'new');
  const where = c.item !== undefined ? `Chapter ${c.chapter} · item ${c.item}` : `Chapter ${c.chapter}`;
  const n = i + 1;
  return `<article class="row ${c.confidence}" id="r${n}">
  <header><label><input type="checkbox" id="ok${n}" data-n="${n}"> <b>#${n}</b></label>
  <span>${esc(where)} · ${FIELD_NAME[c.field]}${c.all ? ' · every place' : ''}</span>
  <span class="conf">${c.confidence === 'high' ? 'High confidence' : 'Check carefully'}</span></header>
  <p class="ch">${esc(titleEn.get(c.chapter) ?? '')}</p>
  <div class="pair${arabic ? ' ar' : ''}"${arabic ? ' dir="rtl" lang="ar"' : ''}>
    <div><small>Now</small><p>${before}</p></div>
    <div><small>Proposed</small><p>${after}</p></div>
  </div>
  <p class="why"${/[\u0600-\u06FF]/.test(c.why) ? ' dir="auto"' : ''}>${esc(c.why)}</p>
</article>`;
});

const high = file.corrections.filter((c) => c.confidence === 'high').length;
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hisn al-Muslim corrections for review</title>
<meta name="claude:search" content="A review sheet of proposed spelling, vowel and translation corrections to a Hisn al-Muslim text. Each row shows the current wording and the proposed wording in context, with the reason, and a box to tick when approved. A Copy button gathers the approved row numbers.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Outfit:wght@600&family=Inter:wght@400;600&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#ffffff,#0b1726);--band:light-dark(#4fb3e8,#123a5c);--ink:light-dark(#10223a,#e8eef6);--soft:light-dark(#3d4f66,#b7c4d4);--line:light-dark(#d6dee8,#24384f);--card:light-dark(#f6f9fc,#11223a);--hot:#ff7a1a;--old:light-dark(#ffe1e1,#5a1f24);--new:light-dark(#dff5e3,#18432a)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif;overflow-x:clip}
.band{background:var(--band);color:light-dark(#10223a,#e8eef6);padding:28px 16px 24px}
.wrap{max-width:1040px;margin:0 auto;padding:0 16px}
h1{font:600 clamp(30px,5vw,46px)/1.05 Outfit,sans-serif;margin:0 0 10px}
.band p{margin:6px 0;max-width:70ch}
.stats{display:flex;flex-wrap:wrap;gap:20px;margin-top:14px;font-weight:600}
.stats b{font:600 30px/1 Outfit,sans-serif;display:block}
.bar{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);padding:10px 0}
.bar .wrap{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
button,select{font:600 16px Inter,sans-serif;min-height:44px;padding:0 16px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
button.main{background:var(--hot);border-color:var(--hot);color:#10223a}
:focus-visible{outline:3px solid var(--hot);outline-offset:2px}
.row{border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:14px 0;background:var(--card)}
.row.medium{border-inline-start:5px solid var(--hot)}
.row header{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}
.row label{display:flex;gap:8px;align-items:center;min-height:44px;cursor:pointer}
input[type=checkbox]{width:24px;height:24px;accent-color:#1f8a4c}
.conf{margin-inline-start:auto;font-size:14px;color:var(--soft)}
.medium .conf{color:var(--hot);font-weight:600}
.ch{margin:0;color:var(--soft);font-size:14px}
.pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin-top:8px}
.pair p{margin:2px 0 0;overflow-wrap:anywhere}
.pair.ar p{font:24px/2.1 Amiri,'Noto Naskh Arabic',serif}
small{font-size:13px;color:var(--soft);font-weight:600}
mark{color:inherit;border-radius:4px;padding:0 2px}mark.old{background:var(--old)}mark.new{background:var(--new)}
.why{margin:8px 0 0;font-size:15px;color:var(--soft)}
.row:has(input:checked){border-color:#1f8a4c}
.foot{color:var(--soft);font-size:14px;padding:20px 0 40px}
@media(max-width:640px){.pair{grid-template-columns:minmax(0,1fr)}}
</style></head><body>
<div class="band"><div class="wrap">
<h1>${file.corrections.length} corrections to check before they ship</h1>
<p>These are proposed fixes to the Hisn al-Muslim text in the Jariya app: vowel marks, letters, chapter titles and a few English lines. None of them reaches Learners until a qualified reviewer approves it.</p>
<p>Please check each row against a printed Hisn al-Muslim. Tick the rows that are right, then press Copy approved and send the list back. Rows marked "Check carefully" need the printed text to settle them.</p>
<div class="stats"><span><b>${high}</b>high confidence</span><span><b>${file.corrections.length - high}</b>check carefully</span><span><b id="count">0</b>ticked</span></div>
</div></div>
<div class="bar"><div class="wrap">
<button class="main" id="copy" type="button">Copy approved</button>
<select id="show" aria-label="Show"><option value="all">Show all</option><option value="medium">Only "check carefully"</option><option value="open">Only not ticked</option></select>
<span id="msg" role="status"></span>
</div></div>
<main class="wrap">
${rows.join('\n')}
<p class="foot">Highlighted in red: the text as the source has it. In green: the proposed text. Only the highlighted part changes; the words around it are shown for context. Quran wording inside ﴿…﴾ is never corrected here: the app shows it from the Quran Foundation text.</p>
</main>
<script>
{
  const boxes = [...document.querySelectorAll('input[data-n]')];
  const KEY = 'hisn-review-ticks';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(boxes.filter((b) => b.checked).map((b) => b.dataset.n))); } catch {} };
  try { const was = JSON.parse(localStorage.getItem(KEY) || '[]'); boxes.forEach((b) => { if (was.includes(b.dataset.n)) b.checked = true; }); } catch {}
  const count = () => { document.getElementById('count').textContent = boxes.filter((b) => b.checked).length; };
  const show = document.getElementById('show');
  const filter = () => {
    for (const b of boxes) {
      const row = b.closest('.row');
      row.hidden = (show.value === 'medium' && !row.classList.contains('medium')) || (show.value === 'open' && b.checked);
    }
  };
  boxes.forEach((b) => b.addEventListener('change', () => { save(); count(); filter(); }));
  show.addEventListener('change', filter);
  document.getElementById('copy').addEventListener('click', async () => {
    const ok = boxes.filter((b) => b.checked).map((b) => b.dataset.n);
    const text = 'Approved Hisn corrections: ' + (ok.length ? ok.join(', ') : 'none') + ' (of ' + boxes.length + ')';
    const msg = document.getElementById('msg');
    try { await navigator.clipboard.writeText(text); msg.textContent = 'Copied ' + ok.length + ' row numbers.'; }
    catch { msg.textContent = text; }
  });
  addEventListener('claude:export', (e) => e.detail.setRows('main', boxes.map((b) => {
    const row = b.closest('.row');
    const [now, prop] = row.querySelectorAll('.pair p');
    return { Row: b.dataset.n, Where: row.querySelector('header span').textContent, Now: now.textContent, Proposed: prop.textContent, Why: row.querySelector('.why').textContent, Approved: b.checked ? 'yes' : 'no' };
  })));
  count();
}
</script>
</body></html>
`;
if (missing.size) console.warn(`${missing.size} corrections not found in context:\n${[...missing].join("\n")}`);
writeFileSync(resolve(outArg), html);
console.log(`${file.corrections.length} corrections → ${resolve(outArg)}`);
