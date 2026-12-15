# Jariya Scholar Review Workbench

Zero-backend local workbench for Classical Arabic teachers and Hausa reviewers to curate and sign off on:

1. **Layer 3 `quran_fragments`** (drafted clean-room from MAQAM CC BY 4.0 via `server/src/teacher/fragmentDrafter.ts`), tagging `unanimous` (safe for `under_13` & Stage 1–2) vs. `majority_with_ikhtilaf` (Intermediate+ disclosure).
2. **Layer 4 `balaghah_notes`** (verified structural contrast cards in `en`/`ar`/`ha`).
3. **Arabic–Hausa Cognate Bridges (`hausa_cognates`)**.

## Usage

1. Open `tools/scholar-review/index.html` directly in any local browser.
2. Enter your Reviewer ID, load a drafted JSON file, verify spans/consensus, and click **Export Signed JSON**.
3. Commit the reviewed JSON and seed via:
   ```bash
   cd server && npx tsx --env-file=.env scripts/import-scholar-curated.ts <path/to/curated.json>
   ```
   The seeder rejects any row marked `scholarReviewed: true` without a non-empty `reviewerId`.
