import fs from 'fs';
import path from 'path';

/**
 * Today never shows a loading state: each card draws from what is on the phone, or is left out
 * until it is. This reads both Today screens and every file of the app they draw from directly,
 * and fails on any loading marker, so the rule cannot break quietly.
 */
const ROOT = path.join(__dirname, '..', '..', '..', '..');
const ENTRIES = ['app/(tabs)/today.tsx', 'src/screens/today/TodaySwift.tsx'];

const LOADING = [
  /\bSwiftLoading\b/,
  /\bShimmer(List)?\b/,
  /\bActivityIndicator\b/,
  /['"`]Loading/,
  /\bcopy\.loading\w*/,
  /(status|kind):\s*['"]loading['"]/,
];

function resolve(from: string, spec: string): string | null {
  const base = path.join(path.dirname(path.join(ROOT, from)), spec);
  for (const ext of ['.tsx', '.ts', '/index.tsx', '/index.ts']) {
    if (fs.existsSync(base + ext)) return path.relative(ROOT, base + ext);
  }
  return null;
}

/** The entry files, and the app files they import (one step: the cards and their hooks). */
function todayFiles(): string[] {
  const files = new Set(ENTRIES);
  for (const entry of ENTRIES) {
    const src = fs.readFileSync(path.join(ROOT, entry), 'utf8');
    for (const m of src.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
      const file = resolve(entry, m[1]);
      if (file) files.add(file);
    }
  }
  // The cards drawn through a shared file, and the hooks the cards read.
  for (const extra of [
    'src/screens/today/cards.tsx',
    'src/features/today/useReflectionText.ts',
    'src/features/today/usePortionHero.ts',
    'src/features/roots/useRootOfTheDayCard.ts',
  ]) files.add(extra);
  // The UI kit and the strings define the loading pieces; only who uses them matters here.
  return [...files].filter((f) => !f.startsWith('src/ui/swift/') && f !== 'src/ui/swift.ts' && !f.startsWith('src/api/') && f !== 'src/copy.ts');
}

it('reads enough of Today to mean something', () => {
  const files = todayFiles();
  expect(files).toEqual(expect.arrayContaining([
    'src/features/today/PortionHero.tsx',
    'src/features/today/ReflectionCard.tsx',
    'src/features/roots/RootOfTheDayCard.tsx',
    'src/screens/today/PortionHeroSwift.tsx',
  ]));
});

it('never shows a loading state on Today', () => {
  const found: string[] = [];
  for (const file of todayFiles()) {
    const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (LOADING.some((re) => re.test(line))) found.push(`${file}:${i + 1}: ${line.trim()}`);
    });
  }
  expect(found).toEqual([]);
});
