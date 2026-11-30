# Jariya: the guided daily session

Status: written for review · 2026-11-10 · branch `feat/daily-session` (built on `feat/root-words`)

Every rule from the earlier specs still applies:
- Expo Go only;
- design tokens only;
- contrast of 4.5:1 for text and 3:1 for UI;
- no spinners;
- Quran text never animates, blurs or glows;
- every screen has a retry card;
- Reduce Motion is respected;
- copy lives in `mobile/src/copy.ts` and never says "daily portion".

In `mobile/`, never run `prettier --write` on existing files.

## 1. Why

The app has good parts (Today, the reader, reviews, roots, the reflection, the celebration), but nothing walks you through them. The user felt "it's missing something". The session turns about 10 minutes into one guided, finished thing, using screens that already exist.

## 2. Decisions (agreed with the user)

| Topic | Decision |
|---|---|
| Reading step | The real reader, opened at today's portion, with a session bar on top. It is not a separate reading screen. |
| Skipping | Every step can be skipped. Leaving keeps your place until local midnight. Steps with nothing to do are left out when the session starts. |
| Whose session | The active learner's. Each learner has their own session per day. |
| Server | No changes. |

## 3. Steps

The steps are worked out once, when the session starts, in this order:

| Step | Included when | Screen | Done when |
|---|---|---|---|
| `read` | always | `/reader/[chapter]?verse=N` with the session bar | the portion is complete. Without a daily goal: when the person taps Next. |
| `review` | at least one ayah is due (`useHifzDue`) | `/review` with the session bar | the review session finishes |
| `root` | the root data is available | `/session/root` (new) | Next is tapped |
| `reflect` | always (the step hides itself if the reflection fails) | `/session/reflect` (new) | Next is tapped |

**Where reading starts:**
- With a portion: its first ayah that isn't done yet, or its first ayah if all are done.
- Without a daily goal or portion: the saved Continue position, else Al-Fatiha.

**Finish:**
- If today's goal is met and the celebration hasn't shown today (`useCelebration.shouldShow`), go to `/done`.
- Otherwise go to `/session/summary` (new): "Session complete", followed by one line per step, either "Read 6 ayat", "Reviewed 3", or "Skipped".
- The Done button returns to Today.

## 4. Session state

`src/state/session.ts` holds a persisted zustand store, AsyncStorage key `jariya.session`, keyed by learner.

```ts
type StepKind = 'read' | 'review' | 'root' | 'reflect';
type StepState = 'todo' | 'done' | 'skipped';
type Session = { date: string; steps: { kind: StepKind; state: StepState }[]; current: number };
```

**Actions:**
- `sessionFor(learnerId, date)` returns `Session | null`. A session from another date counts as none.
- `start(learnerId, date, kinds)`
- `complete(learnerId, kind)`
- `skip(learnerId, kind)`
- `clear()`, which runs on sign-out through `resetSignedOutState`, like the other stores.

**`current`** is the first step that is still `todo`. The session has finished when no step is `todo`.

**Navigation** lives in a small pure function plus one helper:
- `nextRoute(session, ctx)` returns the route for the current step, or `'finish'`;
- `goNext()` calls `nextRoute` and replaces the current screen with that route.

`router.replace` is used so that Back from a step returns to Today, not to the previous step.

## 5. The session bar

`src/features/session/SessionBar.tsx` is shown only when the active learner has an unfinished session today and the current step matches the screen.

**Layout:**
- left: "Step 2 of 4 · Review";
- right: a quiet **Skip** text button;
- under them, a primary **Next: Root of the day** button, which appears when the step is done.

**Read step:**
- The bar also shows "Read 6 of 10", taken from the portion.
- When the portion completes, the bar marks `read` done.
- Next is visible from then on. With no goal, Next is visible at once.

**Behaviour:**
- Height is at least 52 pt, and it grows with Dynamic Type.
- In the reader it sits below the fixed header. In the review screen it sits above the content.
- It never covers Quran text.
- It uses the chrome Glass. Its only animation is the Next button fading in, which is instant under Reduce Motion.

## 6. New screens

These are `app/session/root.tsx`, `app/session/reflect.tsx` and `app/session/summary.tsx`. They are card-stack pages inside `Stack.Protected`, each showing the session bar's step line, Skip and Next.

**Root:**
- Picks a word from the portion just read: the word whose root has the most occurrences in the Quran, ignoring roots under 3 occurrences.
  - Ties go to the first word in Quran order.
  - The data comes from `useAyahRoots` for the portion's ayat. At most 10 ayat are fetched, the first ten of the portion.
  - Without a portion, the step uses the Root of the day instead.
- The screen shows:
  - the ayah with that word tinted (static);
  - the root letters;
  - the meaning, from `useWordRoot` for that word;
  - "This word: noun";
  - **See all**, which opens the root page;
  - **Next**.
- If roots are unavailable or the lookup fails, the step completes itself and moves on. It never shows an error.

**Reflect:**
- Shows the day's reflection (`useReflection`): the Arabic, the translation and the reference, as on Today's card, but larger, with **Next**.
- If it fails: an ErrorCard with retry, and Skip still available.

**Summary:** described in §3.

## 7. Today

The primary button sits above the family flow's "Your stream" card:

| State | Button | Action |
|---|---|---|
| No session today | **Start today's session** | builds the steps and goes to the first |
| Session in progress | **Continue session · step 2 of 4** | goes to the current step |
| All steps done or skipped | **Session done ✓** | opens the reader at the Continue position ("Read again") |

The existing "Continue reading" button in the stream card stays as it is, for people who just want to read.

## 8. Testing

**Unit tests:**
- The step builder covers: no reviews due drops `review`; roots unavailable drops `root`; no goal still includes `read`.
- `nextRoute` returns the right route for each step, and `finish` at the end.
- The store's start, complete and skip; another date's session counts as none; sign-out clears it.
- The root pick covers the most frequent root, a tie in Quran order, no root of at least 3 occurrences, and no portion falling back to the Root of the day.

**Component and route tests:**
- Today shows the three button states, and Start goes to the reader at the portion's first open ayah.
- The session bar shows the step and count, Skip goes to the next step, and Next appears when the portion completes.
- Leaving and returning resumes at the same step.
- Review finishing goes to the next step.
- The root step tints the word, and a failure moves on silently.
- The reflect step has a retry.
- Finish goes to `/done` when the celebration is due, otherwise to the summary.

**Device:** run one full session in each theme.

## 9. Out of scope

- A parent running a session for a child.
- Session reminders.
- Session history and statistics.
- Changing the step order.
