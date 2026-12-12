---
status: accepted
amends:
  - 0015-madinah-route-as-book-chapters.md
  - 0016-grammar-is-the-madinah-route.md
---

# The Madinah Route is a SwiftUI screen with a sentence that grows

The owner asked to build the Route canvas's growing-sentence map next, and said "go ahead use swift UI".

## Decision

1. `/practice/grammar` renders `GrammarRouteSwift` on iOS and `GrammarRouteScreen` elsewhere, the same twin pattern as Words and the reader sheets. Both keep the same test ids (`grammar-route`, `route-tally`, `route-next`, `route-<id>`, `grammar-back`) and one test suite runs against both.
2. On top of the chapter list sits "The sentence you are building": one Arabic sentence (`sentence.ts`, 10 stages) that grows across the 24 chapters, from هَذَا كِتَابٌ (chapter 1) to عَلَى الْمَكْتَبِ ثَلَاثَةُ كُتُبٍ جَدِيدَةٍ (chapter 19). The learner taps a stop to see the sentence there; words that chapter added sit on gold; stops that add something are ringed in gold. A stop that adds nothing shows the sentence from the stop before. The view opens at the next chapter not done.
3. The Arabic line is drawn by React Native (`SentenceLine`, Noto Kufi Arabic) even inside the SwiftUI screen, through `SwiftRNHostView`, so harakāt are never clipped and there is one renderer for Arabic. It is teaching Arabic written by Jariya, labelled not Quran (ADR 0015's exception); no Quran text is involved.
4. Nothing here is graded or sent to Review; the done marks stay the learner's own notes.

## To check

- An Arabic teacher should check the ten sentence stages (with the rest of the Route's Arabic).
- The SwiftUI layout has only been tested in jest with the @expo/ui mock; it needs a look on an iPhone and iPad.
