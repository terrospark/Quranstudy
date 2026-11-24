---
status: accepted
---

# Grammar Items share the FSRS Review queue

Grammar Items are scheduled by the server's existing FSRS scheduler as a new item type in the unified due queue (`GET /reviews/due`), next to words. They are not scheduled by a separate grammar scheduler. A Learner sees one due count on the Practice tab's Next up hero, and one Review mixes word cards and Grammar Items. The Learner's existing review limits cover both.

We chose this for three reasons. The server is already the only authority on due dates, and a second scheduler would split that. The Practice tab redesign (2026-11-17) removed competing review entry points, and a separate grammar review would bring them back. And Learners include children, who should not have to manage two "due" numbers.

Grammar Items are graded automatically instead of by self-rating: wrong on the first attempt is Again, right after using the hint is Hard, and right is Good. Easy is never given. Self-rating a grammar answer is confusing, especially for children.

## Considered Options

- **A separate Leitner scheduler for grammar, with its own Review button.** Simpler to build and to explain, but it gives two due counts, two sets of limits and a second review entry point.
- **Self-rated FSRS grades for Grammar Items (Again/Hard/Good/Easy), as words use.** More signal for the scheduler, but grammar answers are objectively right or wrong, and a choice of four ratings is hard for children.

## Consequences

- Grammar Item IDs must be stable: renaming or deleting one orphans its review state. Content changes keep the ID and edit the text.
- Review screens must render Grammar Items as well as word cards.
- Review limits (`max_vocab_reviews`) now count grammar too. Their name and copy may need widening.
- Grammar Items are opt-in on `GET /reviews/due` (`include=grammar_item`), so older clients that don't opt in never see grammar items.
