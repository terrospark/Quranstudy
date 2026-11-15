# Practice › Words: from a count to a learning map

Date: 2026-11-16. Branch: feat/sand-redesign. Requested by the owner ("what can we do with the words
section in practice showing the total number of words. go ahead").

Today the Words card on Practice shows only "N words", and All Words is an alphabetical list with
a state chip. The Qur'an's vocabulary is very uneven: a few hundred lemmas make up most of the
text. Showing that turns the count into a reason to keep going.

## 1. Text coverage (server)
- Every lemma in the vocabulary gets `occurrences`: how many words in the Qur'an have that lemma
  (from `quran_words`, the same filter as `VOCAB_LEMMAS_SQL`).
- The vocab summary adds `coverage`: { mastered, learning } = the share (0–1) of all word
  occurrences in the Qur'an (all `quran_words` rows, 77,429) whose lemma is mastered / learning.
- Cache per-lemma counts in memory with the lemma list (they never change).

## 2. Words card (Practice)
- Title "Words", then "312 of 1,642 known · 41% of the Qur'an's words".
- A thin three-part bar under it: mastered (teal), learning (gold), new (outline), widths by
  text coverage, not by lemma count, with an accessibility label that says the numbers.
- Unchanged: tapping opens All Words.

## 3. All Words
- Each row shows how often the word appears ("×1,234") under the gloss.
- Sort: "Most frequent" (default) | "A–Z". Server `sort=frequency|alpha`.
- Type filter chips: All · Nouns · Verbs · Adjectives · Names (`pos=N|V|ADJ|PN`), combined with
  the state filter and search.
- A line above the list: "The 100 most frequent words make up 54% of the Qur'an" style insight,
  computed by the server for the current filter (`topShare` for the first 100 by frequency).
- Tapping a row opens a word detail sheet `/practice/word?lemma=` with the gloss, state,
  occurrences, and the grammar sections already built for the reader word sheet (same-word list,
  verb paradigm) — reuse `WordGrammarSection`/`mobile/src/api/roots.ts`, do not duplicate.

Both the React Native screens and their SwiftUI twins (`swift/AllWordsSwift.tsx`, the Practice
screen's Swift variant) get the change.
