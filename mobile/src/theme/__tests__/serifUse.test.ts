import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';

// The serif is for long reading (translations, tafsir, explanations). Headings, prompts and
// scores are sans, so the bold serif has no place outside the theme and the tafsir renderer.
const root = join(__dirname, '..', '..', '..');
const allowed = ['src/theme/', 'src/features/tafsir/'];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'node_modules' ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

it('no heading uses the bold serif', () => {
  const offenders = [join(root, 'src'), join(root, 'app')]
    .flatMap(sources)
    .map((path) => relative(root, path))
    .filter((path) => !allowed.some((prefix) => path.startsWith(prefix)))
    .filter((path) => /CrimsonPro-SemiBold|readingBold/.test(readFileSync(join(root, path), 'utf8')));
  expect(offenders).toEqual([]);
});
