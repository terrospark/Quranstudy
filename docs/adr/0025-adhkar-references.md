# 0025. Adhkar references

Date: 2026-12-18
Status: accepted

## Context
Every dhikr in the printed Ḥiṣn al-Muslim carries a footnote naming where it was narrated
("Al-Bukhari, cf. Fathul-Bari 11/113; Muslim 4/2083"). The hisnmuslim.com data the app is built
from (ADR 0023) has no references, so the app showed none.

## Decision
- References are bundled with the book, one per item: `HisnItem.source = { en, ar }`, written by
  `scripts/build-hisn.ts` from `mobile/scripts/hisn/references.json` (keyed by hisnmuslim item id).
- English comes from open-hadith-data's `hisn.json` (sunnah.com's Ḥiṣn al-Muslim, CC0). Its
  numbering is the hisnmuslim.com item id, so it joins by id; all 267 were checked against the
  item's Arabic text. Scanning slips are corrected in the data file.
- Arabic comes from asellam/HisnElMuslim (MIT). Its order and splits differ, so items were matched
  chapter by chapter on Arabic text and on the page numbers both references cite; every match
  agrees with the English numbers except 21 ("ibid."), 130 and 149, whose English was written from
  the Arabic. The data file lists these edits.
- The page shows one reference at the foot of the leaf, like a footnote: the Arabic one in the
  Arabic interface, the English one in English and Hausa. Notes longer than 160 characters (some
  carry the book's whole footnote) fold to three lines with "Show more".
- The build fails if an item lacks either reference or a reference holds Quran wording (﴿﴾ or the
  basmala), keeping ADR 0023's rule.

## Consequences
- About 80 KB more in the bundle (`hisn.generated.ts` 268 → 349 KB).
- Hausa readers see the English reference; a Hausa translation can be added later as `source.ha`.
