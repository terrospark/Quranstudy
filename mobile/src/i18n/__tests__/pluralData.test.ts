// A language without plural data would format every count with the "other" form on Hermes.
import fs from 'fs';
import path from 'path';
import { languages } from '../generated/catalog';

/** The plural-data file a language uses: its own, or its base language's. */
function dataFor(code: string, loaded: Set<string>): string | undefined {
  return [code, code.split('-')[0]].find((c) => loaded.has(c));
}

it('loads plural rules for every language in the catalog', () => {
  const source = fs.readFileSync(path.join(__dirname, '../polyfills.ts'), 'utf8');
  const loaded = new Set([...source.matchAll(/locale-data\/([A-Za-z-]+)'/g)].map((m) => m[1]));
  expect(languages.map((l) => l.code).filter((code) => !dataFor(code, loaded))).toEqual([]);
});
