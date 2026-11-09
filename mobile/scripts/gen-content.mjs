// Regenerates src/features/account/content.ts from the legal docs.
// Run from mobile/: node scripts/gen-content.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const docs = resolve(here, '../../docs');
const out = resolve(here, '../src/features/account/content.ts');

const read = (name) => readFileSync(resolve(docs, name), 'utf8');
const body =
  `// Generated from docs/PRIVACY.md and docs/CREDITS.md by scripts/gen-content.mjs — do not edit.\n` +
  `export const PRIVACY_MD = ${JSON.stringify(read('PRIVACY.md'))};\n\n` +
  `export const CREDITS_MD = ${JSON.stringify(read('CREDITS.md'))};\n`;
writeFileSync(out, body);
