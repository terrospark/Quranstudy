# 32. The whole Quran's text is kept on the phone, page by page

Date: 2026-12-25. Status: accepted by the owner; not to be released before the permission below is
settled. Changes ADR 0007, which kept offline downloads to the Learner's Focus Track.

## Context

The Mushaf and Study asked the API for every page and surah they opened, so they were slow on a weak
connection and empty without one. The owner asked for both to work from the phone.

## Decision

- The app saves the text and one translation of all 604 Madani pages, each as its own file, exactly
  as the API sent it. The Mushaf opens a page's file; Study joins the files of a surah, and uses them
  only when every ayah is there. Anything missing comes from the API as before.
- It downloads by itself on Wi-Fi, about 9 MB, and carries on after an interruption. The Learner can
  start it on mobile data, stop it or clear it.
- A page is fetched again from its fourth day and is not used after its sixth, because the server's
  own copy can already be a day old and seven days is the limit.
- The files live in the cache folder: out of iCloud backups, and the system may clear them.
- Nothing is bundled in the app. Page fonts (about 124 MB) stay behind their own button.

## Consequences

- **Permission is open.** ADR 0007 relies on Quran Foundation's Content Sync API for a copy on the
  phone. These files are built from the standard content API. Before release, either Quran Foundation
  confirms this use or the pages move to Content Sync.
- The whole text takes about 41 MB on the phone.
- Quran Foundation's page and surah routes give different `text_uthmani_tajweed` for 594 words. Study
  now shows what the page route gives, as the Mushaf always has. It is shown as received.
- The IndoPak print is saved only as its pages are opened: most of its pages start in the middle of
  an ayah, so a surah cannot be put together from them.
