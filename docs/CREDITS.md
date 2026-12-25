# Credits

<!-- Shown in the app under profile button → About & credits. Keep this file and app/lib/features/info/info_screens.dart in sync. -->

## Quran content
Quran text, translations, tafsir, Quran Foundation recitation audio and word-by-word data are
provided by **Quran Foundation** (https://quran.foundation) through its Content APIs. Jariya
displays this content exactly as provided.

Each translation is the work of its translator: **Saheeh International**, **M.A.S. Abdel Haleem**,
**T. Usmani**, **M. Pickthall**, **A. Yusuf Ali** and **Al-Hilali & Khan** in English, and
**Abubakar Mahmood Jummi** in Hausa. The one you are reading is the one chosen in the reader's
settings.

Additional verse-by-verse recitations are streamed from **AlQuranCloud / Islamic Network**
(https://alquran.cloud) for educational use and are identified in the reciter picker. The
recordings remain copyrighted by their respective reciters; AlQuranCloud's
[terms](https://alquran.cloud/terms-and-conditions) apply, and removal requests are honored.

Whole-surah recitations with ayah timings are streamed from **mp3quran.net**
(https://mp3quran.net), limited to complete Hafs ʿan ʿAsim recordings that come with timings, and
are identified as such in the reciter picker. The recordings remain copyrighted by their
respective reciters, and removal requests are honored. Word timings for mp3quran.net recordings
come from **quran-word-align** by Voltaro Studio, licensed under the **Creative Commons
Attribution 4.0 International License (CC BY 4.0)**.

The English translation read aloud is **Sahih International**, recited by **Ibrahim Walk**, with
audio from **everyayah.com** (https://everyayah.com).

Recitations you download for offline listening are kept on your phone only for your own
listening; they stay copyrighted by their reciters, as above.

## Root, morphology and grammar data
Each word's root and grammatical form come from the **Quranic Arabic Corpus**
(https://corpus.quran.com), © Kais Dukes, licensed under the GNU General Public License.
The data is used unmodified. The corpus builds on the verified Uthmani Quran text of the
**Tanzil Project** (https://tanzil.net).

Where a server has imported it, morphology also comes from the **MAQAM Quranic Corpus**
(https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus) by Muhammad Saeed, Nizar Habash et al.
(CAMeL Lab, New York University Abu Dhabi), licensed under the **Creative Commons Attribution 4.0
International License (CC BY 4.0)**.

## Grammar lessons
Levels 1 to 3 of the grammar path follow the order of the lessons in the **Madinah Arabic course**
by **Dr. V. Abdur Rahim**. The explanations, words, examples and drills are written fresh by
Jariya; nothing is copied from the books. Not made or endorsed by Dr. Abdur Rahim or the Islamic
University of Madinah.

## Mosques nearby
Mosque names and places are from **OpenStreetMap** (https://www.openstreetmap.org/copyright),
© OpenStreetMap contributors, available under the **Open Database License (ODbL)**. Some searches are
powered by **Geoapify** (https://www.geoapify.com/).

## Adhkar
The supplications and remembrances are from **Ḥiṣn al-Muslim** (Fortress of the Muslim) by
**Saʿīd ibn Wahf al-Qaḥṭānī**. The Arabic text, English translation and transliteration come from
**hisnmuslim.com** (https://www.hisnmuslim.com). The Quran the book quotes is not taken from it:
it is shown from Quran Foundation like all Quran in Jariya.
The recordings of each dhikr are hisnmuslim.com's Arabic audio, copied unchanged to the
foundation's own storage so the app does not lean on their servers. hisnmuslim.com's owner stated
the book's content is free to use (2026-12-15).

The reference under each dhikr (where the book took it from) comes from two copies of the book:
- English: **open-hadith-data** (https://github.com/Jaguar16/open-hadith-data, release v1.1.0,
  `hisn.json`, taken from sunnah.com's Ḥiṣn al-Muslim). Its structured data is dedicated to the
  public domain (CC0 1.0). Scanning slips were corrected, and items 21, 130 and 149 were written
  from the Arabic reference (see `mobile/scripts/hisn/references.json`).
- Arabic: **HisnElMuslim** by Abdellah SELLAM (https://github.com/asellam/HisnElMuslim,
  `hisn.json`), MIT License:

  > Copyright (c) 2021 Abdellah SELLAM
  >
  > Permission is hereby granted, free of charge, to any person obtaining a copy of this software
  > and associated documentation files (the "Software"), to deal in the Software without
  > restriction, including without limitation the rights to use, copy, modify, merge, publish,
  > distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
  > Software is furnished to do so, subject to the following conditions:
  >
  > The above copyright notice and this permission notice shall be included in all copies or
  > substantial portions of the Software.
  >
  > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
  > BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
  > NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
  > DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  > OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

The book was found through the **Islamic Pro - Azkar API** dataset
(https://github.com/YousefAsalya/Islamic-Pro-azkar-API, commit
`d793023e3b69c91674023f692425950c8ebbb64d`), MIT License:

> MIT License
>
> Copyright (c) 2026 Islamic Pro - Azkar API Contributors
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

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
- **Reem Kufi** by the Reem Kufi Project Authors (https://github.com/aliftype/reem-kufi) and
  **Noto Naskh Arabic** by the Noto Project Authors (https://github.com/notofonts/arabic), both SIL
  Open Font License 1.1 (`mobile/assets/fonts/OFL-ReemKufi.txt`, `OFL-NotoNaskhArabic.txt`), each cut
  to one weight. They draw the Arabic title and the adhkar of Ḥiṣn al-Muslim.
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
