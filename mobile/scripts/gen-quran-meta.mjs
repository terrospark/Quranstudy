// Regenerates src/api/quranMeta.json: the surah and juz lists the app ships with, so the Read tab
// never waits on the network for them. They are the API's own answers, trimmed to the fields
// parseChapter and parseJuz read. Run from mobile/: node scripts/gen-quran-meta.mjs
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = process.env.API_BASE_URL ?? 'https://jariya-api.alameenfoundation.org';
const out = resolve(dirname(fileURLToPath(import.meta.url)), '../src/api/quranMeta.json');

async function get(path) {
  const res = await fetch(`${base}${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

const chapters = (await get('/v1/content/chapters?language=en')).chapters.map((c) => ({
  id: c.id,
  name_simple: c.name_simple,
  name_arabic: c.name_arabic,
  translated_name: { name: c.translated_name?.name },
  verses_count: c.verses_count,
  revelation_place: c.revelation_place,
  pages: c.pages?.slice(0, 1),
  bismillah_pre: c.bismillah_pre,
}));
const juzs = (await get('/v1/content/juzs')).juzs.map((j) => ({
  juz_number: j.juz_number,
  verse_mapping: j.verse_mapping,
}));

if (chapters.length !== 114) throw new Error(`expected 114 chapters, got ${chapters.length}`);
if (new Set(juzs.map((j) => j.juz_number)).size !== 30) throw new Error('expected 30 juz');
writeFileSync(out, `${JSON.stringify({ chapters, juzs })}\n`);
console.log(`wrote ${out}`);
