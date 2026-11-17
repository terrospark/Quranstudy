# Reading mode (quran.com style) — design

User wants the reader to look and behave like https://quran.com/al-baqarah?readingMode=arabic&startingVerse=12 (m00475), chosen "Page-flow Arabic text" and "Replace" the scan book (m00482 answers). I could not fetch the page (user stopped the fetch), so the target comes from the quran.com source already recorded in docs/mushaf-layout.md.

## Behaviour
- Layout "Mushaf" in reader settings is the reading mode: typeset Arabic grouped by Quran Foundation page_number + line_number (already built: mobile/src/features/reader/MushafLines.tsx, groupMushafLines), page separators, justified lines, centred short lines.
- Opening `/reader/2?verse=12` starts at the line holding verse 12 (the list mounts at that item, ReaderScreen.tsx initialIndex).
- The scan pager (Madinah Mushaf print) is removed with its edition choice, page-jump sheet, importer, server routes and images, because it froze the phone and carries licensing risk.

## Out of scope
- QCF per-page glyph fonts (604 font files, licensing): text uses the existing script fonts.
