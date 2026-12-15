---
status: accepted
amended_by: 0009-ayah-lessons-from-the-mushaf.md
supersedes: 0004-offline-reading-within-qf-cache-limit.md
---

# Offline Focus Track packs via Quran Foundation Content Sync and MAQAM (CC BY 4.0)

ADR 0004 limited offline reading to rolling page caches because Quran Foundation's standard REST cache terms forbade shipping a bundled Quran database. Quran Foundation's **Content Sync** API (`content.sync.read`) explicitly permits maintaining an offline local copy on-device provided the app re-syncs against QF at least every 7 days.

Separately, migrating Jariya's morphology pipeline from the Quranic Arabic Corpus (GPLv3) to **MAQAM** (`CAMeL-Lab/MAQAM-Quranic-Corpus`, Saeed, Habash et al., *ArabicNLP 2026*, CC BY 4.0 data / MIT code) eliminates GPLv3 copyleft restrictions on caching morphological annotations locally on mobile clients.

## Decision

1. **Quran text, translations, and word glosses** remain 100% verbatim from Quran Foundation, cached offline per Focus Track (starting with Prayer Surahs and Juzuʾ ʿAmma) via **QF Content Sync**, recording `syncedAt` and silently re-syncing within 7 days whenever online (or surfacing a calm refresh prompt if offline past 7 days).
2. **Morphology Focus Track packs** (22-feature MAQAM vectors, roots, patterns/*awzān*, clitics, and Layer 1–2 knowledge graph slices) are served from `/v1/teacher/pack/:trackId` and cached locally under CC BY 4.0 attribution so Learners in low-bandwidth households can run Teacher Engine sessions, *Ṣarf* Forge, and the 604-Page Comprehension Lens completely offline.
3. **Offline writes** (session completions, FIRe credits, compressed reviews, queued words) use Jariya's durable outbox and the existing `offline_replay_events` idempotency ledger (`request_id` UUID) so flaky networks never double-advance FSRS intervals.

## Consequences

- No GPLv3 linguistic data is ever bundled or cached inside the mobile app binary.
- `docs/CREDITS.md` carries full CC BY 4.0 attribution for MAQAM alongside Quran Foundation credits.
- Offline downloads default to the Learner's active Focus Track (small footprint for low-end Android devices) rather than forcing an upfront full-Quran download.
