---
status: accepted
amends: 0006
---

# One chosen way completes the Daily Portion

ADR 0006 said reading alone completes the Daily Portion. That is now one case of a wider rule: the Learner chooses a **Way** (read, memorize, or either), and finishing the portion of any chosen way completes the day. The server still decides whether the day is done. The streak, Quran Lock unlock and the `/done` screen all follow that one answer.

The founder asked for it on 2026-12-20: a Learner who is memorizing should not have to read as well to keep the day, and a Learner who reads should be able to count pages or juz, not only ayat. The full design is `docs/superpowers/specs/2026-12-20-daily-portion-ways-design.md`.

## Decision

- `ways` is `read`, `memorize` or `either`. Each way has its own unit, amount, start and position, and its own slice of ayat per day.
- Reading counts in ayahs, pages, minutes or **juz** (juz amount 1 to 30). Memorizing counts in ayahs or pages (amount 1 to 50).
- With `either`, the first way to finish keeps the day (`completed_by`, never changed once set). The other way is then extra: it is shown and counted, but does not change the day.
- A tick belongs to a way, so the same ayah can be read and memorized on the same day.
- One request may tick many ayat (`verse_keys`, up to 300). A juz is far too large to tick one ayah at a time, and the reader has a "Mark this page read" button for it.
- A memorize session makes its ayat `learning`, never `memorized`. Only the Learner, after the test, says an ayah is memorized, as before. Ayat already `learning` or `memorized` are left as they are.
- Memorize runs are sent when the method session reaches its summary, through the same outbox as reading, so they work offline.

## Considered Options

- **Keep reading as the only way, and treat memorizing as extra.** Simplest, but a Learner who memorizes daily would lose the streak on days they do not read.
- **Count either activity toward one shared amount.** Hard to explain ("3 ayat, read or memorized?") and no clear moment when the day is done.
- **Memorizing marks ayat `memorized` directly.** Rejected: a Learner who only started an ayah would drop out of the learning list and into review before they know it.
- **Separate streaks per way.** Rejected: the Learner has one habit, and one streak is what Quran Lock and the family view already use.
- **One fixed way for everyone.** Rejected: Learners differ (a child reads, an adult memorizes), and `either` lets one Learner do both.

## Consequences

- Today's hero, the portion pages, `/done`, the reader, the Memorize tab and Quran Lock all read `ways`, `completed_by` and both slices from `GET …/daily-portion`.
- Quran Lock treats the portion as completable when `ways` includes memorize, and unlocks when either way reaches zero remaining.
- A Learner on an older app sees only the read portion; with `ways = memorize` set from another phone they see no portion until they update.

## Limits

- A method session covers 3, 5 or 1 ayat per run (three-by-three, kuttab, counter), and a run stays within one surah, so a large memorize amount takes several runs.
- Reading a whole juz is still one tap per page (about 20).
- Memorize units are ayahs and pages only; there is no juz to memorize in one day.
