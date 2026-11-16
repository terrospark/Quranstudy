/* eslint-disable no-console -- a command-line script reports on the terminal */
// One-time (re-runnable) import of word roots.
// Usage: npx tsx --env-file=.env scripts/import-roots.ts <path to the Quranic Arabic Corpus morphology file>
// Download the file from https://corpus.quran.com/download (accepting its GNU GPL terms). Never commit it.
import { readFileSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { createContentDeps } from '../src/content/index.js';
import { Db } from '../src/db/db.js';
import { importRoots } from '../src/roots/importRoots.js';

const file = process.argv[2];
if (!file) {
  console.error('usage: import-roots.ts <corpus morphology file>');
  process.exit(2);
}
const config = loadConfig();
const content = createContentDeps(config);
if (!content) throw new Error('QF_CLIENT_ID / QF_CLIENT_SECRET are not set');
if (!config.DATABASE_URL) throw new Error('DATABASE_URL is not set');

const db = Db.fromUrl(config.DATABASE_URL);
try {
  const r = await importRoots({ db, corpusText: readFileSync(file, 'utf8'), qf: content.client });
  console.log(`Imported ${r.words} words, ${r.roots} roots, ${r.unmatched} unmatched.`);
} finally {
  await db.close();
}
