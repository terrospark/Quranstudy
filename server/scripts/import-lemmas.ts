/* eslint-disable no-console -- a command-line script reports on the terminal */
// One-time (re-runnable) import of the verified lemma catalog.
// Usage: npx tsx --env-file=.env scripts/import-lemmas.ts <path to the Quranic Arabic Corpus morphology file>
// Requires the quran_words import to have run first (import-roots.ts). Derives all lemma
// facts from verified quran_words and cross-checks them against the corpus file; writes
// nothing if the two sources disagree. Never commit the corpus file (GNU GPL).
import { readFileSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { Db } from '../src/db/db.js';
import { importLemmas } from '../src/vocab/importLemmas.js';

const file = process.argv[2];
if (!file) {
  console.error('usage: import-lemmas.ts <corpus morphology file>');
  process.exit(2);
}
const config = loadConfig();
if (!config.DATABASE_URL) throw new Error('DATABASE_URL is not set');

const db = Db.fromUrl(config.DATABASE_URL);
try {
  const r = await importLemmas({ db, corpusText: readFileSync(file, 'utf8') });
  console.log(
    `Imported ${r.lemmas} verified lemmas (cross-checked against ${r.crossCheckedWords} corpus words).`,
  );
} finally {
  await db.close();
}
