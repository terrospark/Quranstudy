/* eslint-disable no-console -- CLI script reports progress on stdout */
// Clean-room candidate Layer 3 fragment drafter over MAQAM (CC BY 4.0).
// Usage: npx tsx scripts/draft-fragments.ts <MAQAM_Gold_data.csv> <out.json> [prayer_surahs|juz_amma|all]
// Output JSON loads directly into tools/scholar-review/index.html for human scholar sign-off.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseMaqam } from '../src/roots/maqam.js';
import { JUZ_AMMA_CHAPTERS, PRAYER_SURAH_CHAPTERS } from '../src/teacher/ayahFrontier.js';
import { draftCandidateFragments } from '../src/teacher/fragmentDrafter.js';

const input = process.argv[2];
const output = process.argv[3];
const scope = process.argv[4] ?? 'prayer_surahs';

if (!input || !output) {
  console.error('usage: draft-fragments.ts <maqam.csv> <out.json> [prayer_surahs|juz_amma|all]');
  process.exit(2);
}

const allowed =
  scope === 'all'
    ? null
    : new Set<number>(scope === 'juz_amma' ? JUZ_AMMA_CHAPTERS : PRAYER_SURAH_CHAPTERS);

const words = parseMaqam(readFileSync(input, 'utf8')).filter(
  (w) => allowed === null || allowed.has(w.chapter),
);
const fragments = draftCandidateFragments(words);

writeFileSync(
  output,
  JSON.stringify(
    {
      scope,
      generatedAt: new Date().toISOString(),
      note: 'All rows start with scholarReviewed: false. Review in tools/scholar-review/index.html before seeding.',
      fragments,
    },
    null,
    2,
  ),
  'utf8',
);

console.log(
  `Drafted ${fragments.length} candidate fragments across ${words.length} tokens -> ${output}`,
);
