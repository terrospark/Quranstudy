# Jariya

A free Quran-learning app by Alameen Foundation. Adults hold accounts; the people learning are Learners, including children managed by a parent.

## Language

**Account**:
The adult (18+ attested) who signs in. Owns one or more Learners.
_Avoid_: User, profile

**Learner**:
A person learning the Quran, whether the adult themselves (`self`) or a child added by a parent. A child Learner has no email; they sign in on a Child Device with the Parent's email, a sign-in name and a Child PIN (or a QR Pairing). The sign-in name is whatever the Parent types; it only has to differ from the Parent's other children.
_Avoid_: Student, kid, child account

**Learner card**:
The top of the Progress tab: the active Learner's name, level and goal, the date they started (Gregorian and Hijri), the current Hijri month and their streak. Tapping it edits the Learner (not on a Child Device).
_Avoid_: Profile card, user card

**Khatmah**:
One complete reading of the Quran, from Al-Fatiha to An-Nas. Shown as the Khatmah ring: 30 segments, one per juz, filled from the ayat read in each surah, with a star on each completed juz. Progress is private; milestones say "May Allah accept it", never points or ranks.
_Avoid_: Khatm, completion score

**Parent**:
The Account holder who manages one or more child Learners and gave parental consent for them.
_Avoid_: Guardian, admin

**Daily Portion**:
A Learner's Quran portion for the day, marked done once per Learner-day. The Learner's **Way** decides what completes it: reading the portion, memorizing it, or either (ADR 0028, which amends ADR 0006). Review, the root word and reflection are optional extras offered afterwards. The server decides whether it is done. Code and API names use `daily_portion` (routes: `/daily-portion`).
The amount is either a free amount (ayat, pages, juz or minutes a day for reading; ayat or pages for memorizing) or worked out from a Khatmah Target.
Learners see the words "Daily Portion" in every client.
_Avoid_: assignment, daily goal, session (for the portion itself)

**Way**:
How a Learner completes the Daily Portion: Read, Memorize, or Either. Each way has its own amount and unit. With Either, the first way to finish keeps the day and the other is extra. A memorize session makes ayat `learning`, never `memorized`.
_Avoid_: mode, track

**Khatmah Target**:
An optional date by which a Learner means to finish a Khatmah. It sets the Daily Portion's amount in ayat or pages, never minutes. Missing days moves the expected finish date later; it never raises the amount by itself.
_Avoid_: deadline, plan

**Hifz**:
Memorizing ayat by heart, tracked per ayah for each Learner. The interface calls it "Memorize". It is a different activity from Practice; the two share one Review queue.
_Avoid_: Practice (that is words and grammar)

**Practice**:
Studying the meaning and language of the Quran through drills on words and Grammar Items. It is not memorization of ayat.
_Avoid_: Memorize, hifz

**Review**:
The one queue of due items for a Learner, drawn from both Hifz and Practice and scheduled by the server. A Learner sees one due count.
_Avoid_: Revision, flashcards, a separate grammar or hifz review

**Reminder**:
A local notification, scheduled on the device and opt-in, for a Learner's Daily Portion or Review, at a set time or a few minutes after a chosen prayer. It is skipped when the portion is already read or nothing is due, and never speaks of missed days.
_Avoid_: Nudge, alert (alerts are for prayer times), push notification

**Bookmark**:
An ayah a Learner chose to save. A Learner has many, can group them, and they follow the Learner across devices. Saving a Bookmark never moves the Reading Position.
_Avoid_: Save point, last read

**Reading Position**:
Where a Learner last stopped reading. It updates on its own as the Learner reads and is not a Bookmark.
_Avoid_: Bookmark, last page

**Interface Language**:
The language of the app's own words: buttons, menus, messages. Each Learner has one; it starts as the Account's choice. Chosen during onboarding and changeable in Settings. It never changes the Quran text and is separate from the Translation.
_Avoid_: App language, locale, translation

**Translation**:
A rendering of the Quran's meaning in another language, from Quran Foundation, shown with the Arabic. Picking an Interface Language suggests the matching Translation when one exists; the Learner can still choose any.
_Avoid_: Interface Language, tafsir (that is commentary)

**Quran Lock**:
An opt-in, off-by-default feature that blocks other apps until the Learner's Daily Portion for the day is done. It comes in two kinds: on a Child Device, set up by the Parent (Android, or iPhone as a Firm lock or Soft lock); or a Self-lock on the Learner's own iPhone. On a Child Device the lock follows the Learner's `daily_portion_settings.timezone`: that timezone decides which day it is and when the Lock Start Time falls.
_Avoid_: app blocker, screen lock, parental lock

**Self-lock**:
A Quran Lock a Learner turns on for their own iPhone, through Apple Screen Time. The Learner chooses the apps and the Lock Start Time; nothing is sent to the server or shown to anyone else. It follows the phone's own clock, and reading the Daily Portion opens it at once, even offline. Up to three Early unlocks a day.
_Avoid_: personal lock, focus mode

**Firm lock**:
A Quran Lock on a child's iPhone set up through Apple's Family Sharing child permission: the child cannot remove it in iPhone Settings. Built but switched off until it has been tested on a real child iPhone.
_Avoid_: strict lock, hard lock

**Soft lock**:
A Quran Lock on a child's iPhone set up with the Parent PIN but without Family Sharing: the child can remove it in iPhone Settings, and Jariya then tells the Parent.
_Avoid_: weak lock, light lock

**Early unlock**:
In a Self-lock only (a Child Device has none; the Parent Override takes its place), opening the blocked apps for 15 minutes before the Daily Portion is read: the Learner taps once, waits 30 seconds, then taps again. Three a day.
_Avoid_: snooze, skip, bypass

**Child Device**:
A phone (Android or iPhone) signed in as one child Learner, through a one-time QR pairing from the Parent or the Parent's email with the child's sign-in name and Child PIN. A Parent can revoke it, which takes effect at once. It runs the child Quran Lock, never a Self-lock.
_Avoid_: Kid's phone, client device

**Pairing**:
The one-time QR token a Parent generates to sign a Child Device in as a Learner.
_Avoid_: Invite, link code, Pairing Code

**Parent PIN**:
The 6-digit code, one per Account, that only the Parent knows and that gates Parent-only settings on a Child Device.
_Avoid_: Parent password, parent gate

**Child PIN**:
The 6-digit code a child Learner uses with the Parent's email and their sign-in name to sign in. It is separate from the Parent PIN.
_Avoid_: Child password

**Lock Start Time**:
The time of day when a Quran Lock begins: set by the Parent, in the Learner's timezone, on a Child Device; set by the Learner, on the phone's clock, in a Self-lock.
_Avoid_: Curfew, schedule

**Allowlist**:
The apps that stay usable during a Quran Lock on a Child Device: Jariya, phone, emergency calling and essential system settings, plus any the Parent adds. A Self-lock has no Allowlist: it blocks only the apps the Learner chose, and Jariya is always left open.
_Avoid_: Whitelist, exceptions

**Parent Override**:
A time-bounded, logged unlock of a Quran Lock granted by a Parent from their own phone, or on the child's phone with the Parent PIN. On an iPhone, one given from the Parent's phone reaches the child's phone at its next sync; one given on the child's phone applies at once.
_Avoid_: Bypass, emergency unlock

**Fail-open**:
When a Child Device has not checked in for 24 hours (`FAIL_OPEN_AFTER_MS` in `server/src/quranLock/state.ts`), the server marks its Quran Lock stale and the phone stops locking. The Parent sees a stale notice in the Family tab.
_Avoid_: Auto-unlock, timeout

**Tamper report**:
A report from a Child Device that a Quran Lock safeguard was turned off: `usage_access_revoked`, `overlay_revoked` or `service_stopped` on Android, `screen_time_revoked` on iPhone (Screen Time permission removed). It is shown in the Family tab. The Parent can also opt in to an email (off by default), sent at most once per 24 hours per Learner.
_Avoid_: Violation, breach alert

**Grammar Topic**:
One Arabic grammar concept a Learner practises, such as idafa or inna and its sisters. Each belongs to a level (Beginner or Intermediate) and has one Rule Card.
_Avoid_: Lesson, chapter, unit

**Rule Card**:
The short refresher for a Grammar Topic: a few plain lines and two examples, shown before a Grammar Drill and behind the hint button.
_Avoid_: Lesson, explanation page

**Grammar Item**:
One question in the grammar bank, with a fixed answer and an explanation. Each has a stable ID and is scheduled for Review like a word. A Grammar Item taken from the Quran carries its surah:ayah reference.
_Avoid_: Question, exercise, card

**Grammar Drill**:
One run of up to 10 Grammar Items, from one Grammar Topic or mixed across a level.
_Avoid_: Session (that is the Daily Session), quiz, test

**Grammar mastery**:
How far along a Learner is with a Grammar Topic, labelled New, Learning or Mastered like vocabulary and read from the Learner's Review state for its Grammar Items.
_Avoid_: Score, level

**Ayah Lesson**:
A lesson built from one real ayah, chosen because it sits just above what the Learner already understands, and taught until they can read it with understanding. Its Arabic is the Quran text exactly as it is read in the reader; nothing in it is invented. It is part of Practice, and what the Learner learns in it joins the one Review queue.
_Avoid_: Teacher session, lesson (alone), unit

**Focus Track**:
The set of surahs a Learner's Ayah Lessons are drawn from, such as the Prayer Surahs or Juz Amma. A Learner has one at a time and can change it.
_Avoid_: Course, path, curriculum

**Read-back**:
The end of an Ayah Lesson: the app reads the ayah word by word with each word's recitation and meaning, then the Learner gives the meaning of each word in order. A wrong choice is a slip, not a failure.
_Avoid_: Quiz, test, render-back

**Slate**:
The ayahs a Learner has read back and not yet recalled cleanly. From the next day the app offers one to read back from memory; a clean reading washes it off. Each Learner has their own slate.
_Avoid_: Backlog, due list (Review owns due items)

**Fātiḥah Journey**:
The seven ayat of Al-Fātiḥah taken as Ayah Lessons on the Learn tab, in order, 1:1 to 1:7. The Prayer Surahs follow it. An ayah is done once the Learner has sat through its lesson and read it back; it is never undone.
_Avoid_: Course, path, stage, level

**Prayer Surahs**:
The seven short surahs the journey goes on to after Al-Fātiḥah: 112, 113, 114, 108, 103, 110 and 109. They open together and may be learned in any order; the ayat inside one are in order (ADR 0029).
_Avoid_: Course, path, stage

**Dyed Page**:
Page 1 of the Mushaf as the Learn tab shows it: the printed words never change colour or move, and the ground behind each done ayah is dyed indigo. The ayah being learned has a faint ground; later ayat are plain.
_Avoid_: Progress bar, map, lit page

**Stop**:
One grammar idea met in one real ayah, named by verse key and QF word positions. Only Stops whose readings a scholar reviewed are graded (now 1:2, 1:5, 1:6); the others are drafts and say so. Replaces the Field Mark.
_Avoid_: Field Mark, grammar lesson, rule, tip

**Visit**:
Going to a Stop: find the word the Malam asks about, see it lit with its partner framed and the idea named, then Compare (graded items) on a reviewed Stop. The lesson's Look step is a Visit.
_Avoid_: Drill, quiz

**Arabic Ladder**:
The one course that takes a Learner from reading the script to the end of the three-book Madinah curriculum. Levels 1 to 3 use Books 1 to 3 of Dr. V. Abdur Rahim's Madinah Arabic course for their lesson order only; every Rung is written fresh by Jariya in plain Arabic labelled not Quran. Never a gate: every Rung is always open (ADR 0013, 0015, 0022).
_Avoid_: Madinah Route, Madinah Book, grammar course

**Rung**:
One chapter of the Arabic Ladder: an explanation, words, examples and Ladder Practice on one point. The interface calls it a "step" with its number ("Step 12"). Progress is the Rungs climbed (the interface says "done"), kept on the phone per Learner.
_Avoid_: Waypoint (the code's older name), lesson, unit

**Level**:
A stretch of the Arabic Ladder: the Ground (reading the script; the interface calls it "Letters and sounds"), then Level 1, 2 and 3 (the order of Books 1, 2 and 3). A Level a teacher of Arabic has not yet read says so.
_Avoid_: Book 1, Book 2, Book 3

**Ladder Practice**: the drills for one Rung of the Arabic Ladder. They use the course's kinds of drill in Jariya's own plain-Arabic sentences, always labelled "not from the Quran", and are never graded (ADR 0014).
_Avoid_: Route Practice

**Steadying**:
Meeting a Rung again after climbing it (the interface says "Refresh"): a short mixed set of questions from Rungs that are due, 1, 3, 7, 21, 60 and then every 120 days after the last time. Separate from Review (the server's queue for Hifz and Practice items); it lives on the phone and never marks anything wrong against the Learner.
_Avoid_: Review (that is the server queue), revision, streak

**Ustādh**:
An optional helper for adult Learners that answers questions about the Arabic of an ayah only from checked sources, and says so when it cannot. Children never see it.
_Avoid_: Tutor, AI teacher, chatbot

**Reading Layout**:
How the reader presents the Quran: word-by-word, Mushaf or Freeroam. The Learner picks one in reader settings.
_Avoid_: Reading mode, view

**Mushaf layout**:
The fixed printed page of 15 lines, with the same line breaks as the printed Mushaf. It is the Mushaf Reading Layout, and Freeroam falls back to it at minimum zoom.
_Avoid_: Page view

**Freeroam**:
The Reading Layout that scrolls the whole Quran continuously by printed page, with a divider between pages. Pinching reflows the text to a larger or smaller size, and zooming out far enough returns to the Mushaf layout.
_Avoid_: Pyramid, free scroll

**Mushaf style**:
The colour scheme of the printed page: Madinah Green, Cyan & Rose, Warm Parchment or Madinah Night. It colours the paper, ink, banners, medallions and the reader's bars, and one choice applies to both the Mushaf layout and Freeroam.
_Avoid_: Theme, skin

**Ayah in view**:
The first ayah fully visible below the header. The header names its surah and page, and Play starts from it when no ayah is selected.
_Avoid_: Current verse, top verse

**Selected ayah**:
The ayah the Learner last tapped, lit whole until tapped again. Play, Bookmarks, Share and Translation act on it in place of the Ayah in view.
_Avoid_: Tapped verse, marked ayah

**Translation card**:
In Freeroam, the Translation of one ayah, the Selected ayah or else the Ayah in view, floating over the page beside it, so the Arabic never moves. While recitation plays it follows the Recited ayah. It is opened from the bar's Translation button, carries Share, and is forgotten when the Learner leaves Freeroam; it does not turn on the Translation shown under every ayah in word-by-word.
_Avoid_: Translation popup, translation toggle, overlay

**Recited ayah**:
The ayah the reciter is reading aloud right now. It glows, and the page follows it unless the Learner has just scrolled.
_Avoid_: Playing verse, active ayah

**Recitation position**:
The ayah the player is on, whether it is sounding or paused. Word by word keeps it marked while paused, so the Learner sees where play resumes; it becomes the Recited ayah only while it is being read aloud.
_Avoid_: Current verse, cursor ayah
