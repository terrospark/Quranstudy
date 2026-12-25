---
status: accepted
amends:
  - 0022-the-arabic-ladder.md
  - 0029-learning-that-sticks.md
---

# Level 1 follows the readers

The founder asked for the Learn tab to teach the way the Madinah Arabic Reader books do. Level 1 already followed their order of points, but its pages worked the other way round: a list of words, then the rule, then the sentences. A reader's lesson opens with pictures and short sentences, goes on to exercises, and gives its "points to remember" and its word list last. The rule arrives when the Learner has already met what it explains.

## Decision

For Level 1 only, a Rung's pages come in this order. A page appears only where the Rung has something for it.

1. **Cover**, with the Rung's picture.
2. **Look.** Every new word as a card with a picture, at most four on a page, laid from the right. A tap says the word and opens its meaning. A word no picture can show has its meaning open from the start, and stands after the words that have one.
3. **Talk.** The example sentences, with the meaning one tap away.
4. **Notice.** About three words that share one point stand together, and the Learner says where they are alike: at the start, the middle or the end. The place lights up whichever was tapped. It is not marked or counted. Only Rungs with data have it.
5. **Practise.** All the questions together, then building, spelling and correcting, then questions from older Rungs. A missed question shows the answer and its reason at once, and still comes back once.
6. **The family story.**
7. **Points to remember**, the note: every idea of the Rung on one page, then the ending card.
8. **The word list**, then listening and word families.
9. **The Quran pages and the end**, as in ADR 0029.

- **The note is never out of reach.** Every page before it has "Open the note", which shows the same note over the page. "See the idea again" opens it at the idea the question tests. The page and the sheet are one component.
- **No word is needed before a page has shown it.** A test walks Level 1 page by page and holds the sentences, questions and story to this.
- **Signs on the ending, and they fade.** On look, notice, note and ending pages a taught word is drawn from the lesson font's own outlines, with a gold bead behind the mark above for -u, a teal drop below for -i, a rose leaf above for -a, a second bead joined to it for the -n, a bar under al- and two dots under the feminine ending. The mark itself is drawn larger on its bead, so it can be read on a small card. Place and shape carry the meaning, and colour repeats it, in fixed light and dark pairs that an accent does not change.
- Signs stand in the Rung that teaches the ending and in the next one. After that a new word is plain and a tap brings them back. A vowel that is not an ending gets no sign. Sentences stay ordinary text, and Quran text is never drawn this way.
- **A picture shows only what it honestly can.** A word it would mislead on has its meaning open instead. People have no faces, and no prophet, angel or Quran text is ever drawn. The pictures are one toy village of wood, clay and cloth: the same house, mosque, school and jar come back from lesson to lesson, and real depth shows what is behind, under, near or far. They are drawn by `tools/pictures/village.py` and ship as image files, so any of them can be changed and drawn again.
- **"Who is this?" moves to the first Rung**, with three words for people, where the books have it.
- **Saved places.** A place kept on the phone now says which page order it was counted in. One from the old order opens at the cover and asks its questions from the start, because 36 question ids now hold another question and an old answer must not stand for it. The store's version is not raised, because that would drop every place. Rungs done, steadying and question ids are unchanged.
- The Ground, Level 2 and Level 3 keep the order of ADR 0029.

### The look (added 2026-12-23)

- **The pictures lead, inside the design the app already has.** Every step has one picture, standing on an eight-point star, and is met with it everywhere: on the Learn tab, on the ladder, on its cover and on its last page. In the Ground and Levels 2 and 3 it is a companion, not a claim about what a word means.
- Each step also keeps one of four colours, mixed from the theme's own, so every theme, light or dark, still looks like itself. Increase Contrast leaves only the outline.
- A question shows its picture only after it is answered. One button leads on every page (see below).
- No step looks locked, because none is. Quran pages stay plain. Order, words, questions and saved places did not change.

### Easier to use (added 2026-12-23)

A walk through the first lessons as a beginner found two "next" buttons on one page, a page count that grew after a wrong answer, words only we understood, and answers hidden below the screen.

- **One button, always in the same place.** The bottom bar holds the only way on. It says "Next"; on a question not yet answered it says "Skip", outlined, because no page is a gate. A page's own action takes its place there.
- **Progress is a bar in parts** (new words, examples, rules, practice, from the Quran), with the part's name above it. The count of pages is no longer shown, because questions asked once more made it grow. A screen reader still hears it.
- **Everyday words.** Start or Continue, Next, Rules, See the rule, Finish for now, Letters and sounds, Refresh. Rung, Ground, climbing and Steadying stay as our own words in code and documents.
- **Less to scroll.** Rules sits in the header, a hint shows once per kind of page, pictures are a little smaller, each page opens at its top, and an answer brings its reason into view.
- **A Learner who already reads Arabic** finds the way past the letters right under the first card. It moves to the foot of the screen once a step is done.

### What moved to match the books

New here: "and" (b1-02), "she", "a girl student" and "he went" (b1-04a), "to" and "he went out" (b1-04b, because b1-04a was full), "a son" (b1-05), "I have" for family, "not", "you went" and "I went" (b1-10), "your father" and "your brother" (b1-11, because b1-10 was full), "she went" (b1-12), "they went" (b1-13), "your" to many and "we went" (b1-14), "your" to many women (b1-15), the words for two (b1-18), and colours and words like "hungry" (b1-22). Moved: "this house" with al- from b1-07 to b1-08, "has" from b1-10 to b1-09, the feminine "who" from b1-09 to b1-12, "which?" from b1-12 to b1-14, "they" for women from b1-15 to b1-13, and the first plurals that change inside from b1-17 to b1-13. The dual in -ayni and the kasra of the -āt plural left Level 1; Level 2 already teaches both. b1-21 opens with a short passage of our own. Al-maktab is "the office" in b1-04a and "a desk" from b1-08.

### What comes from the books and what does not

- From the books: the order of points, the order of a lesson, the kinds of exercise, and teaching with pictures. Single dictionary words are shared by any course.
- Not from the books: every sentence, story, question, explanation and drawing. They are written or drawn for Jariya. No line, conversation, character or picture is copied.
- No teacher has read this Arabic yet, and the app goes on saying so where it did. Lessons stay labelled "not from the Quran".

## Considered Options

- **The new order in every level.** Rejected for now: Levels 2 and 3 have few words a picture can show, and their Rungs have not been checked for words used before they are shown.
- **The rule on a page of its own near the start as well.** Rejected: the Learner would read it first and have nothing to notice. The note one tap away serves whoever wants it early.
- **Raising the store's version.** Rejected: it would empty every saved place, in all levels.
- **Asking again after a miss, as other levels do.** Rejected here: with two or three options, a second guess teaches little, and the reason is what the Learner needs.

## Consequences

- A Learner who finished the first Rung before this change meets the words for people in the second Rung without having seen their cards. The note of the second Rung now gives those meanings.
- Meanings and explanations are still in English only. Page names and buttons are in English, Arabic and Hausa.
- New lines have no recorded voice until they are sent to be recorded. They are listed as awaiting, show no sound button, and the page teaches without them.
- A new Level 1 word should come with a picture, or its card opens with the meaning.
