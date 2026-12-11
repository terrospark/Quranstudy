# Credits

Shown in the app under **profile button → About & credits**. Keep this file and
`app/lib/features/info/info_screens.dart` in sync.

## Quran content
Quran text, translations, tafsir, Quran Foundation recitation audio and word-by-word data are
provided by **Quran Foundation** (https://quran.foundation) through its Content APIs. Jariya
displays this content exactly as provided.

Additional verse-by-verse recitations are streamed from **AlQuranCloud / Islamic Network**
(https://alquran.cloud) for educational use and are identified in the reciter picker. The
recordings remain copyrighted by their respective reciters; AlQuranCloud's
[terms](https://alquran.cloud/terms-and-conditions) apply, and removal requests are honored.

Whole-surah recitations with ayah timings are streamed from **mp3quran.net**
(https://mp3quran.net), limited to complete Hafs ʿan ʿAsim recordings that come with timings, and
are identified as such in the reciter picker. The recordings remain copyrighted by their
respective reciters, and removal requests are honored.

## Root, morphology and grammar data
Morphological, lexical, clitic and root annotations for the 77,429 tokens of the Quran come from the
**MAQAM Quranic Corpus** (https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus) by Muhammad Saeed,
Nizar Habash et al. (CAMeL Lab, New York University Abu Dhabi; *ArabicNLP 2026*), licensed under the
**Creative Commons Attribution 4.0 International License (CC BY 4.0)** for data and the **MIT
License** for code. Jariya indexes MAQAM features into its learning knowledge graph and attributes
all derived packs under CC BY 4.0.

Legacy root imports previously referenced the **Quranic Arabic Corpus** (https://corpus.quran.com),
© Kais Dukes (GNU GPL v3), built on the verified Uthmani Quran text of the **Tanzil Project**
(https://tanzil.net); server deployments migrating via `server/scripts/import-maqam.ts` replace QAC
morphology with MAQAM.

## Fonts
- **Amiri Quran** by Khaled Hosny and the Amiri Quran Project Authors, SIL Open Font
  License 1.1 (`app/assets/fonts/AmiriQuran-OFL.txt`). Interim Quran script font.
- **Sora** by the Sora Project Authors (headings), **Inter** by Rasmus Andersson (text) and
  **Noto Kufi Arabic** by the Noto Project Authors (Arabic interface), all SIL Open Font
  License 1.1 (`app/assets/fonts/OFL-Sora.txt`, `OFL-Inter.txt`, `OFL-NotoKufiArabic.txt`).
- **Figtree** by the Figtree Project Authors (interface) and **Crimson Pro** by the Crimson
  Pro Project Authors (reading text), both SIL Open Font License 1.1
  (`mobile/assets/fonts/OFL-Figtree.txt`, `OFL-CrimsonPro.txt`).
- **Instrument Sans** by the Instrument Sans Project Authors (interface text) and
  **Bricolage Grotesque** by the Bricolage Grotesque Project Authors (headings), both SIL
  Open Font License 1.1 (`mobile/assets/fonts/OFL-InstrumentSans.txt`,
  `OFL-BricolageGrotesque.txt`). Used for English; other languages use the system font.
- **Noto Nastaliq Urdu** by the Noto Project Authors, SIL Open Font License 1.1
  (`mobile/assets/fonts/OFL-NotoNastaliqUrdu.txt`). Draws the IndoPak script option.
- **Scheherazade New** by SIL Global, SIL Open Font License 1.1
  (`mobile/assets/fonts/OFL-ScheherazadeNew.txt`). Draws the Naskh and Modern spelling scripts.
- **Surah name font v2** from the **Quranic Universal Library** by Tarteel and contributors
  (https://qul.tarteel.ai), cut down to its 114 surah-name glyphs (`mobile/assets/fonts/SurahNames.ttf`).
  Draws surah names in the surah chooser. Licence still being confirmed with QUL.
- Planned: **KFGQPC Uthmanic Script HAFS** (King Fahd Glorious Quran Printing Complex),
  as distributed by Quran Foundation, credited to Quran Foundation once bundled.

## Recitation model
Following your recitation uses the **tajweed-v2** speech model by Hisnlabs
(https://huggingface.co/Hisnlabs/tajweed-v2), licensed under the Apache License 2.0; its licence
text and notice ship in the app (`mobile/modules/jariya-recite/ios/Resources/tajweed-v2-LICENSE.txt`
and `tajweed-v2-NOTICE.md`). It builds on `tarteel-ai/whisper-base-ar-quran` (Apache-2.0) and
`obadx/muaalem-model-v3_2` (MIT). The model runs with **ONNX Runtime** by Microsoft, MIT License
(`mobile/modules/jariya-recite/ios/Resources/onnxruntime-LICENSE.txt`); the notices for the
third-party code it contains (protobuf, abseil, ONNX, flatbuffers and others) ship with it
(`onnxruntime-ThirdPartyNotices.txt`). The expected sounds of each
word were made from the **Tanzil** Quran text (https://tanzil.net, Creative Commons Attribution
3.0) using **quran-transcript** (MIT, with its bundled Tanzil text under CC BY 3.0; licence in
`mobile/modules/jariya-recite/ios/Resources/quran-transcript-LICENSE.txt`), and the audio
features use the filter bank from **faster-whisper** (MIT).

## Open-source software
Flutter, Riverpod, go_router, just_audio, Dio, Fastify, Supabase and their contributors.
Full licence texts are available in the app via Flutter's licence page.
