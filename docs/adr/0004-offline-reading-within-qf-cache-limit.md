---
status: superseded
superseded-by: 0007-qf-content-sync-and-maqam-offline-packs.md
---

# Offline reading stays inside Quran Foundation's 7-day cache limit

Quran Foundation's developer terms allow us to cache content for at most 7 days and forbid shipping a Quran database inside the app. So Jariya does not offer a downloadable "whole Quran" pack. Instead it caches every page a Learner opens, fetches the next few Daily Portions ahead of time, and refreshes both quietly whenever the phone is online, so the 7-day window keeps rolling forward.

We will also ask QF in writing for permission to offer a full offline pack. If they agree, this decision is replaced.

Recitation audio comes from AlQuranCloud, which has its own terms, so whole-surah audio downloads are decided separately.

## Considered Options

- **Bundle or download the full Quran text.** The best offline experience, but it breaks QF's terms.
- **Require a connection to read.** Simplest, but reading fails on a bad network, which is common for many of our Learners.

## Consequences

- The query cache must be stored on the device, and every cached item records when it was fetched so anything older than 7 days is thrown away.
- Prefetching uses data, so it runs on Wi-Fi by default.
