---
status: accepted
amends:
  - 0009-ayah-lessons-from-the-mushaf.md
amended_by:
  - 0011-field-marks-grammar-on-the-mushaf.md
  - 0029-learning-that-sticks.md
---

# The Learn tab is the Fātiḥah Journey on a Dyed Page

The Learn tab carried two courses at once: the old four-stage lesson course (`quranLessons`, a lit page 1 tied to a hand-built word→lesson map) and the Teacher Engine feed, which chose its next word by lemma across Focus Tracks, never by ayah. A Learner could not say which ayah they had understood, a lesson in progress was lost on leaving, and iOS drew a second SwiftUI copy of everything.

## Decision

1. **One course: Al-Fātiḥah, ayah by ayah.** The Learn tab teaches only the seven ayat of Al-Fātiḥah as Ayah Lessons (ADR 0009), in order. The old course and the Focus Track feed leave the Learn tab; their data, routes and the `/learn-path` screen stay, and nothing is deleted.
2. **Order is enforced by the server.** `GET /v1/learners/:id/teacher/journey` returns each ayah as `done | current | later`. `GET …/teacher/session?verseKey=1:N` answers `409 journey_out_of_order` for an ayah after `current`. `POST …/teacher/journey/ayah-done {request_id, verseKey}` records an ayah once (idempotent, in order) in `learner_ayah_journey` (RLS `is_my_learner`). Done is never undone.
3. **The lesson for an ayah teaches that ayah.** `buildAyahSession` picks the target lemma from the ayah itself (the frontier over one ayah), unlocks the same ayah, and draws distractors from Al-Fātiḥah. When every lemma is already known, the lesson is the Malam reading and the Learner reading back, with no drill and no `session/complete`.
4. **The Dyed Page.** The tab shows page 1 exactly as the Mushaf prints it (QCF V2 glyphs, Quran Foundation words, the printed lines; the UthmanicHafs fallback when the font is missing). The words are the resist: always in the page's ink, never moved or recoloured. Behind each done ayah the ground is dyed indigo, at the largest opacity that keeps ink contrast ≥ 7:1 (or the plain page's own, if lower) in every palette, light, dark and high contrast. A newly done ayah's dye rises word by word in reading order and settles from wet green to indigo, once per Learner; with reduce motion it is drawn still and announced. Seven knots under the page are the seven ayat to a screen reader; they are a place, not a score.
5. **The ayah's meaning waits for its lesson.** The Quran Foundation translation of an ayah is shown on the Learn tab only once that ayah is done. Tapping any word shows its Quran Foundation gloss, before and after.
6. **A lesson resumes.** The place in a lesson (beat, drill, results) is kept on the device per Learner and ayah for seven days; a lesson whose questions have changed starts again.
7. **One screen everywhere.** The Learn tab is the React Native screen on iOS too; the SwiftUI Learn screen and Teacher feed are removed. A guest sees the same page undyed, can tap words, and is offered an account.
8. **Today and Done** point at the next ayah ("Continue Al-Fātiḥah · Ayah N"); when all seven are done they show no lesson.

## Consequences

- Learners finish a real, bounded thing: the surah they recite in every prayer.
- Surahs after Al-Fātiḥah need a later decision; the journey table allows only `1:1`–`1:7` today.
- Old `lesson_progress` rows and grammar Review items from the retired course stay and keep coming due in Review.
- The dye colours, Hausa and Arabic strings, and large-text layout have not yet been checked on a device.
