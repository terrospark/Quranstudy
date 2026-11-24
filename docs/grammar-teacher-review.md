# Grammar content: items for a native teacher to check

The grammar bank (`server/content/grammar/`) was written and reviewed without a
native Arabic teacher. Every Quran quote was checked word for word against
api.quran.com (`text_uthmani`). The items below are correct as far as the
reviewers could tell, but a teacher should confirm them before release.

## Beginner

1. **nominal-sentence.03** (112:2 ٱللَّهُ ٱلصَّمَدُ): taught as mubtada' + khabar. This is the majority analysis; some read ٱلصَّمَدُ as a second khabar or a na't. Swap for an invented sentence if you want no debate.
2. **nominal-sentence.05** (87:17): the tap target is the whole token وَٱلْـَٔاخِرَةُ, including the وَ, but the explanation names only ٱلْـَٔاخِرَةُ.
3. **definite-indefinite.07** (94:5): the distractor مَعَ is a noun (zarf) made definite by idafa. It is not the answer, but a sharp student could ask about it.
4. **nominal-sentence.11**: "بَيْتٌ كَبِيرٌ" is treated as a phrase ("a big house"), not a sentence. That is correct, because an indefinite mubtada' needs a justification, but a teacher may want to explain why.
5. **number.04 / definite-indefinite.03**: the distractors وَلَدَةٌ and الْكِتَابًا are deliberately impossible forms. Confirm they are acceptable as teaching distractors.
6. **gender.09**: عَيْنٌ (spring) is feminine without ـة, which beginners have not met yet.
7. **prepositions.13**: بِ glossed "with / by" (instrument): "He taught by means of the pen".

## Intermediate

- **kana-sisters.14** (112:4): asks only for the ism أَحَدٌۢ, which is agreed. The khabar is debated (كُفُوًا or لَهُ), so the item avoids it.
- **kana-sisters.11** (78:40): the ism of كُنتُ is the attached تُ, so the item asks only for the khabar تُرَٰبًۢا.
- **inna-sisters.12** (85:12): the khabar لَشَدِيدٌ carries lām al-muzaḥlaqa, which the explanation describes as "only adds emphasis".
- **idafa.14 / verbal-sentence.13**: ٱسْمَ as maf'ūl bihi of سَبِّحِ (87:1); نَصْرُ as fā'il of جَآءَ (110:1). ٱلْفَتْحُ, which is joined to نَصْرُ by وَ, is not offered as an option.
- **kana-sisters.06**: the explanation says خَضْرَاءَ never takes tanwin (a diptote), said of this word only.
- **inna-sisters.10**: الْبَيْتُ صَغِيرٌ لَكِنَّ الْحَدِيقَةَ كَبِيرَةٌ has no وَ before لَكِنَّ. It is grammatical; وَلَكِنَّ is more common.
- **verbal-sentence.06**: only 2 options, شَرَحَتِ / شَرَحَ. The kasra on ـتِ is there to join the next word.

## Known content follow-ups

- "Build the sentence" is graded against one word order. Every prompt now pins the order (for example "Start with …"). If new items are added, check them for a second valid order, or add `alternates` to the schema.
- Some verses repeat across topics (96:2, 105:1).
- The prepositions Rule Card says "always kasra", which oversimplifies. Transliteration style (dots and macrons) is inconsistent between cards.
