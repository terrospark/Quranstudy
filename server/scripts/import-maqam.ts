/* eslint-disable no-console -- a command-line script reports on the terminal */
// One-time (re-runnable) import of MAQAM (CC BY 4.0) Quranic morphology and Layer 1-2 knowledge graph.
// Usage: npx tsx --env-file=.env scripts/import-maqam.ts <path to MAQAM CSV/TSV file> [datasetVersion]
// Download from https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus (CC BY 4.0 data / MIT code). Never commit the data file.
import { readFileSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { createContentDeps } from '../src/content/index.js';
import { Db } from '../src/db/db.js';
import { importMaqam } from '../src/roots/importMaqam.js';

const file = process.argv[2];
const datasetVersion = process.argv[3] ?? '1.0';
if (!file) {
  console.error('usage: import-maqam.ts <maqam csv/tsv file> [datasetVersion]');
  process.exit(2);
}
const config = loadConfig();
const content = createContentDeps(config);
if (!content) throw new Error('QF_CLIENT_ID / QF_CLIENT_SECRET are not set');
if (!config.DATABASE_URL) throw new Error('DATABASE_URL is not set');

const db = Db.fromUrl(config.DATABASE_URL);
try {
  const r = await importMaqam({
    db,
    maqamText: readFileSync(file, 'utf8'),
    qf: content.client,
    datasetVersion,
  });
  console.log(
    `Imported MAQAM v${datasetVersion}: ${r.words} words, ${r.roots} roots, ${r.lemmas} lemmas, ${r.knowledgeNodes} knowledge nodes, ${r.knowledgeEdges} edges (${r.unmatched} unmatched).`,
  );
} finally {
  await db.close();
}
