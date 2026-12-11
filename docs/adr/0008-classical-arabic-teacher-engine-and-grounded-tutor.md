---
status: accepted
amended_by: 0009-ayah-lessons-from-the-mushaf.md
---

# Classical Arabic Teacher Engine architecture and grounded AI Ustādh boundary

Jariya's Learn tab previously combined 11 static hardcoded lessons, a grammar bank with 70.2% invented non-Quranic sentences, a Page-1-only `LitMushafPage`, and separate Words and Grammar entry tiles—with no syntactic (*iʿrāb*) layer and no implicit repetition link between reading and vocabulary review.

## Decision

1. **Unified Learn Tab + Reference Drawer:** Replace the Learn tab's static lesson list and separate Words/Grammar tiles with a single **Unified Teacher Engine Feed** driven by a 4-Layer Quranic Comprehension Knowledge Graph (Layer 1 Clitics/Particles → Layer 2 Root × *Wazn* → Layer 3 *Iʿrāb* Fragments & *ʿĀmil* Links → Layer 4 *Balāghah*). Keep Words (My Lexicon / Root Explorer) and Grammar (Rule Cards) accessible via a lightweight **Reference** drawer in the Learn header and word taps.
2. **Live `i+1` Frontier & Default Focus Track:** Dynamically compute per-ayah comprehension over `user_vocab_records` + `skill_progress` (zero invented counts, zero `root is null` auto-known inflation). Default new Learners to **Prayer Surahs** (Al-Fātiḥah + Surahs 105–114) flowing into Juzuʾ ʿAmma, while allowing any Learner to switch to their active Hifz/Daily Portion surah or any surah.
3. **Age-Adaptive Pedagogy & Guest Taste:** Assume basic Mushaf script reading (always assisted by QF audio). Adapt grammar terminology by `age_band` (plain intuitive labels for `under_13`; progressive classical terms for `13_17` and adults with an adult Day-1 toggle). Guests receive a zero-sign-up interactive **"Taste of Al-Fātiḥah"** (1:1–1:2) session before being invited to create a free profile.
4. **FIRe + Repetition Compression over `ts-fsrs` (ADR 0002):** Propagate fractional implicit stability credit down the knowledge graph **only upon verified active comprehension** (strictly preserving "exposure ≠ recall"), and compress 3+ due items that co-occur in one real ayah into a single Ayah Comprehension Challenge in `GET /reviews/due`.
5. **Zero-Synthesis & Strict Quran-Text Purity:** Never mutate Quranic text or fabricate unattested Arabic word forms. All drills use 100% authentic unmodified QF Quranic text; only a tiny, clearly badged **"Arabic Lab"** sandbox uses 3-word non-Quranic classical minimal pairs to demonstrate vowel-flipping safely.
6. **Clean-Room Scholar-Verified Layer 3–4 & Hausa Cognates:** Draft Layer 3 fragment candidates from MAQAM (CC BY 4.0) via a clean-room script and curate them in `tools/scholar-review/`. No `quran_fragments`, `balaghah_notes`, or `hausa_cognates` row is ever served unless `scholar_reviewed = true` with a recorded `reviewer_id`. Beginner drills draw exclusively from `consensus_status = 'unanimous'` rows.
7. **Learn ↔ Read Bridge:** Generalize `LitMushafPage` into a **604-Page Fading Comprehension Lens** (4 progressive fade stages) inside Learn and as an **opt-in, off-by-default toggle** in the Read tab's Mushaf, with tap-to-queue ("Add to my Learn frontier").
8. **Adult-Only Strictly Grounded AI "Ustādh" (`/v1/tutor/*`, Milestone 2):** Tier 0 remains 100% deterministic and offline-capable for all ages. `/v1/tutor/*` is hard-blocked for `under_13` and `13_17` profiles (`403`), requires explicit adult opt-in, answers **only** Arabic morphology/syntax questions backed by verified MAQAM + `scholar_reviewed` fragments (politely declining *fiqh*, *tafsīr*, and unverified *iʿrāb* with a link to QF tafsir), supports `en`/`ar`/`ha`, enforces a daily fair-use quota + `(verse_key, word_pos, question_intent, lang)` cache, and displays QF-mandated AI labels, DB citations, and a 1-tap inaccuracy report button.

## Consequences

- Delivered in three verified stages: **Phase 0** (bug fixes, MAQAM migration, vocab reconciliation, ADRs), **Milestone 1** (Unified Learn feed, *Ṣarf* Forge, 604-Page Comprehension Lens, FIRe + Repetition Compression, offline Focus Track packs), and **Milestone 2** (`tools/scholar-review/`, Fragment Snap & *ʿĀmil* Beams, *Iʿrāb* Switchboard + Arabic Lab, *Balāghah* Lens, Hausa Cognate Bridge, adult `/v1/tutor/*`).
- Follows ADR 0005 (Expo RN + `@expo/ui` SwiftUI twins ship first) and ADR 0003 (`shared/strings/{en,ar,ha}.json`).
