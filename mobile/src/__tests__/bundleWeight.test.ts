/**
 * Guards two JS-bundle savings (measured 2026-12-08 with `npx expo export --platform ios`):
 * - the Mushaf width tables ship as assets, not JavaScript (~1.3 MB of Hermes bytecode);
 * - sign-in uses @supabase/auth-js alone, not supabase-js with its database, storage and realtime clients.
 * Both regress silently in a single import, so this scans the app's own source for them.
 */
const fs = jest.requireActual('fs') as {
  readdirSync(p: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  readFileSync(p: string, enc: string): string;
  statSync(p: string): { size: number };
};
const path = jest.requireActual('path') as { join(...p: string[]): string; resolve(...p: string[]): string; dirname(p: string): string };
declare const __dirname: string;

const ROOT = path.resolve(__dirname, '../..');

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'generated' ? [] : sources(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const files = [...sources(path.join(ROOT, 'src')), ...sources(path.join(ROOT, 'app'))].map((file) => ({
  file: file.slice(ROOT.length + 1),
  dir: path.dirname(file),
  text: fs.readFileSync(file, 'utf8'),
}));

it('imports supabase-js nowhere in the app (auth-js only)', () => {
  const offenders = files.filter((f) => /from ['"]@supabase\/supabase-js['"]|require\(['"]@supabase\/supabase-js['"]\)/.test(f.text));
  expect(offenders.map((f) => f.file)).toEqual([]);
});

it('bundles no JSON over 100 KB into the JavaScript', () => {
  const big: string[] = [];
  for (const f of files) {
    for (const match of f.text.matchAll(/(?:require\(|from\s+)['"](\.[^'"]+\.json)['"]/g)) {
      const target = path.resolve(f.dir, match[1]);
      if (fs.statSync(target).size > 100_000) big.push(`${f.file} -> ${match[1]}`);
    }
  }
  expect(big).toEqual([]);
});
