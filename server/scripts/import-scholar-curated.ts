/* eslint-disable no-console -- CLI seeder reports progress on stdout */
// Seeds scholar-reviewed Layer 3 quran_fragments, Layer 4 balaghah_notes, and hausa_cognates.
// Usage: npx tsx --env-file=.env scripts/import-scholar-curated.ts <curated.json>
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { loadConfig } from '../src/config.js';
import { Db } from '../src/db/db.js';

const FragmentSchema = z
  .object({
    id: z.string().min(1),
    verseKey: z.string().regex(/^\d{1,3}:\d{1,3}$/),
    chapter: z.number().int().min(1).max(114),
    verse: z.number().int().min(1),
    startPos: z.number().int().min(1),
    endPos: z.number().int().min(1),
    fragmentType: z.enum([
      'idafah',
      'jar_majrur',
      'mawsuf_sifah',
      'harf_nasb',
      'isharah',
      'jumlah_ismiyyah',
      'jumlah_filiyyah',
      'fronted_object',
    ]),
    governorPos: z.number().int().nullable().default(null),
    governedPos: z.number().int().nullable().default(null),
    roleMap: z.record(z.string(), z.number().int()).default({}),
    consensusStatus: z.enum(['unanimous', 'majority_with_ikhtilaf']).default('unanimous'),
    ikhtilafNote: z.record(z.string(), z.string()).nullable().default(null),
    provenance: z.string().default('clean_room_maqam'),
    scholarReviewed: z.boolean(),
    reviewerId: z.string().nullable(),
  })
  .refine((f) => !f.scholarReviewed || Boolean(f.reviewerId?.trim()), {
    message: 'scholarReviewed = true requires a non-empty reviewerId',
  });

const BalaghahSchema = z
  .object({
    id: z.string().min(1),
    verseKey: z.string().regex(/^\d{1,3}:\d{1,3}$/),
    deviceType: z.enum([
      'taqdim',
      'jumlah_ismiyyah_vs_filiyyah',
      'tarif_tankir',
      'voice_shift',
      'iltifat',
      'other',
    ]),
    contrastArabic: z.string().min(1),
    explanationEn: z.string().min(1),
    explanationAr: z.string().min(1),
    explanationHa: z.string().min(1),
    consensusStatus: z.enum(['unanimous', 'majority_with_ikhtilaf']).default('unanimous'),
    ikhtilafNote: z.record(z.string(), z.string()).nullable().default(null),
    scholarReviewed: z.boolean(),
    reviewerId: z.string().nullable(),
  })
  .refine((b) => !b.scholarReviewed || Boolean(b.reviewerId?.trim()), {
    message: 'scholarReviewed = true requires a non-empty reviewerId',
  });

const CognateSchema = z
  .object({
    root: z.string().min(2),
    hausaWord: z.string().min(1),
    hausaGloss: z.string().min(1),
    bridgeNoteHa: z.string().min(1),
    scholarReviewed: z.boolean(),
    reviewerId: z.string().nullable(),
  })
  .refine((c) => !c.scholarReviewed || Boolean(c.reviewerId?.trim()), {
    message: 'scholarReviewed = true requires a non-empty reviewerId',
  });

const BundleSchema = z.object({
  fragments: z.array(FragmentSchema).default([]),
  balaghah: z.array(BalaghahSchema).default([]),
  hausaCognates: z.array(CognateSchema).default([]),
});

const file = process.argv[2];
if (!file) {
  console.error('usage: import-scholar-curated.ts <curated.json>');
  process.exit(2);
}

const config = loadConfig();
if (!config.DATABASE_URL) throw new Error('DATABASE_URL is not set');
const parsed = BundleSchema.parse(JSON.parse(readFileSync(file, 'utf8')));

const db = Db.fromUrl(config.DATABASE_URL);
try {
  await db.asService(async (q) => {
    for (const f of parsed.fragments) {
      await q.query(
        `insert into quran_fragments
           (id, verse_key, chapter, verse, start_pos, end_pos, fragment_type, governor_pos, governed_pos,
            role_map, consensus_status, ikhtilaf_note, provenance, scholar_reviewed, reviewer_id, reviewed_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12::jsonb,$13,$14,$15, case when $14 then now() else null end)
         on conflict (id) do update set
           start_pos = excluded.start_pos,
           end_pos = excluded.end_pos,
           governor_pos = excluded.governor_pos,
           governed_pos = excluded.governed_pos,
           role_map = excluded.role_map,
           consensus_status = excluded.consensus_status,
           ikhtilaf_note = excluded.ikhtilaf_note,
           scholar_reviewed = excluded.scholar_reviewed,
           reviewer_id = excluded.reviewer_id,
           reviewed_at = excluded.reviewed_at`,
        [
          f.id,
          f.verseKey,
          f.chapter,
          f.verse,
          f.startPos,
          f.endPos,
          f.fragmentType,
          f.governorPos,
          f.governedPos,
          JSON.stringify(f.roleMap),
          f.consensusStatus,
          f.ikhtilafNote ? JSON.stringify(f.ikhtilafNote) : null,
          f.provenance,
          f.scholarReviewed,
          f.reviewerId,
        ],
      );
    }
    for (const b of parsed.balaghah) {
      await q.query(
        `insert into balaghah_notes
           (id, verse_key, device_type, contrast_arabic, explanation_en, explanation_ar, explanation_ha,
            consensus_status, ikhtilaf_note, scholar_reviewed, reviewer_id, reviewed_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11, case when $10 then now() else null end)
         on conflict (id) do update set
           contrast_arabic = excluded.contrast_arabic,
           explanation_en = excluded.explanation_en,
           explanation_ar = excluded.explanation_ar,
           explanation_ha = excluded.explanation_ha,
           consensus_status = excluded.consensus_status,
           ikhtilaf_note = excluded.ikhtilaf_note,
           scholar_reviewed = excluded.scholar_reviewed,
           reviewer_id = excluded.reviewer_id,
           reviewed_at = excluded.reviewed_at`,
        [
          b.id,
          b.verseKey,
          b.deviceType,
          b.contrastArabic,
          b.explanationEn,
          b.explanationAr,
          b.explanationHa,
          b.consensusStatus,
          b.ikhtilafNote ? JSON.stringify(b.ikhtilafNote) : null,
          b.scholarReviewed,
          b.reviewerId,
        ],
      );
    }
    for (const c of parsed.hausaCognates) {
      await q.query(
        `insert into hausa_cognates
           (root, hausa_word, hausa_gloss, bridge_note_ha, scholar_reviewed, reviewer_id, reviewed_at)
         values ($1,$2,$3,$4,$5,$6, case when $5 then now() else null end)
         on conflict (root) do update set
           hausa_word = excluded.hausa_word,
           hausa_gloss = excluded.hausa_gloss,
           bridge_note_ha = excluded.bridge_note_ha,
           scholar_reviewed = excluded.scholar_reviewed,
           reviewer_id = excluded.reviewer_id,
           reviewed_at = excluded.reviewed_at`,
        [c.root, c.hausaWord, c.hausaGloss, c.bridgeNoteHa, c.scholarReviewed, c.reviewerId],
      );
    }
  });
  console.log(
    `Imported ${parsed.fragments.length} fragments, ${parsed.balaghah.length} balaghah notes, ${parsed.hausaCognates.length} Hausa cognates.`,
  );
} finally {
  await db.close();
}
