# 32. The whole Quran's text is kept on the phone, page by page

Date: 2026-12-25. Status: accepted by the owner; needs the server's Content Sync copy switched on
(`QF_SYNC_ENABLED`) before the download does anything. Changes ADR 0007, which kept offline downloads to the Learner's Focus Track.

## Context

The Mushaf and Study asked the API for every page and surah they opened, so they were slow on a weak
connection and empty without one. The owner asked for both to work from the phone.

## Decision

- The app saves the text and one translation of all 604 Madani pages, each as its own file, exactly
  as the API sent it. The Mushaf opens a page's file; Study joins the files of a surah, and uses them
  only when every ayah is there. Anything missing comes from the API as before.
- The server keeps its own copy of the Quran text, word data, three Mushaf layouts and the reader's
  translations through Quran Foundation's Content Sync, asked for changes twice a day. It answers pages,
  surahs and single ayat from that copy and marks those answers `synced`, but only while the copy is at
  most a day old. After that it reads the live API as before, unmarked; an older copy stands in only
  when the live API fails, and past seven days only while Quran Foundation cannot be reached.
- The download saves only pages marked `synced`. Quran Foundation's terms allow a lasting offline copy
  only through Content Sync, and allow the server to refresh the phones from its own synced copy at
  least every seven days. Pages kept because a Learner opened them stay under the one-week cache rule.
- It downloads by itself on Wi-Fi, about 9 MB, and carries on after an interruption. The Learner can
  start it on mobile data, stop it or clear it.
- A page is fetched again from its fourth day and is not used after its sixth, because the text
  marked `synced` can already be a day old and seven days is the limit.
- The files live in the cache folder: out of iCloud backups, and the system may clear them.
- Nothing is bundled in the app. Page fonts (about 124 MB) stay behind their own button.

## Consequences

- No separate permission is needed while the copy is synced: see the developer terms, "Serving devices
  from your backend" (read 2026-12-25).
- The server stores the copy as about 1,600 compressed blocks of 50 ayat (12 MB) in the closed schema
  `qf`, not as the one row per record that the plan of 2026-12-04 described. Its views for the search
  plan do not exist.
- All 604 Madani and 548 IndoPak pages were compared with the live API on 2026-12-25. Two things differ:
  23 end-of-ayah signs no longer carry the address of a recording that does not exist, and some IndoPak
  ayat that run over two pages carry the other page's number as their label.
- The first copy takes about a minute and 400 MB of memory on the server.
- The whole text takes about 41 MB on the phone.
- Quran Foundation's page and surah routes give different `text_uthmani_tajweed` for 594 words. Study
  now shows what the page route gives, as the Mushaf always has. It is shown as received.
- The IndoPak print is saved only as its pages are opened: most of its pages start in the middle of
  an ayah, so a surah cannot be put together from them.
