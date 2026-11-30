# Mushaf line layout research

- Quran.com groups words by their Quran Foundation `page_number` and `line_number`; the line remains the unit of layout.
- In reading mode, ordinary lines use flex `space-between`, spreading words across the line without resizing glyphs.
- Explicitly center-aligned pages and selected short final lines use centered alignment; chapter headings are separate components.
- Font scale is a reader preference applied consistently, while QCF fonts are page-specific (`p{page}.woff2`) to reproduce printed Mushaf pages.
- This implementation follows the line grouping, uniform page sizing, inter-word distribution, and centered exceptions; it adapts font size to the available mobile width.

Sources:
- https://raw.githubusercontent.com/quran/quran.com-frontend-next/production/src/components/QuranReader/ReadingView/groupLinesByVerses.ts
- https://raw.githubusercontent.com/quran/quran.com-frontend-next/production/src/components/Verse/VerseText.tsx
- https://raw.githubusercontent.com/quran/quran.com-frontend-next/production/src/components/Verse/VerseText.module.scss
- https://raw.githubusercontent.com/quran/quran.com-frontend-next/production/src/components/Verse/pageUtils.ts
- https://raw.githubusercontent.com/quran/quran.com-frontend-next/production/src/utils/fontFaceHelper.ts
- https://api.quran.com/api/v4/verses/by_page/1?words=true&word_fields=line_number&per_page=1
