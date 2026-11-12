# Reader SwiftUI chrome: a full native rebuild of everything but the Quran text

## 1. Decisions (agreed with the user, 2026-11-12)

The user asked to use SwiftUI "all through Reader and Practice." This spec covers the Reader
half; Practice is a separate spec and plan, built second, after the Reader is checked on a
device. Agreed:

1. **The Quran text stays React Native.** The word-by-word Arabic, the per-word gloss, the
   repeat ring and the highlight fade keep their existing `VerseTile`/`FlashList` implementation
   unchanged. Only the chrome around it — the header, the audio pill, the bottom toolbar, and
   every sheet (playback, reciter, surah info, surah/juz map) — becomes SwiftUI.
2. **Every new SwiftUI screen keeps its React Native version as the Android/web/jest fallback**,
   switched at runtime exactly as the four tabs already are (`swiftUIScreens()` from
   `src/ui/swift/available.ts`). Nothing built in Phase 4 is deleted; it becomes the fallback.
3. **Build order: the Reader first, checked on the user's iPhone and iPad, before Practice
   starts** — the same device-first discipline §4.6 used for the four tabs, and the one that
   caught real bugs every time it was followed this project.

## 2. How native chrome sits over a React Native list

The Reader's body is a scrolling React Native list that must stay exactly as it is (§1.1): its
scroll position, bookmarking, auto-scroll and viewability tracking all depend on it being the
root scroll view. Two ways to put SwiftUI around it were considered:

- **A. One full-screen SwiftUI host with the RN list hosted inside it** (`RNHostView`), the way
  Today hosts the river. Rejected for the Reader: a full-screen, virtualised, auto-scrolling RN
  list inside a SwiftUI host is unproven in this app, and a fault there would break reading
  itself.
- **B. The RN screen stays the root; each piece of chrome is its own small SwiftUI host,
  positioned by React Native.** Chosen. This is the pattern the app's native adapters already use
  and have had checked on a device (`SegmentedControl`, `Slider`: a `Host` with `matchContents`
  inside an RN view). The list is untouched; only what is drawn in the overlays changes.

So the Reader does **not** use a full-screen page host. A `SwiftPage` shape (the pushed-screen
counterpart to `SwiftScreen`) is still needed for Practice's fully native screens, and is defined
in that spec, not here.

Sheets are different: a sheet's whole content is chrome, so each sheet is one host —
**`SwiftSheet`** (`src/ui/swift/SwiftSheet.tsx`): `Host` → `ScrollView` → `VStack` with the sheet
padding, no header row (the system sheet draws the drag handle and handles dismissal), painted
with the page colour.

## 3. The Reader screen itself

`ReaderScreen.tsx` keeps its structure: the `FlashList`, then three absolutely positioned
overlays. On iOS each overlay renders its SwiftUI version; elsewhere the existing RN one.

- **`ReaderHeaderSwift.tsx`**: back, the surah chip (opens the playback sheet), the map button,
  the more button (the same `ActionSheetIOS` menu `readerMenu.ts` already builds), close. Native
  `Button`s with SF Symbols in an `HStack`, on glass when glass is on.
- **`AudioPillSwift.tsx`**: play/pause (`Button`), a `ProgressView` for how far through the surah
  with a small `Circle` marker at the same fraction, the ayah clock (`useAudioClock`), and the
  points (`useReadingStats`).
- **`ReaderToolbarSwift.tsx`**: show/hide translation, search, the centre button to the playback
  sheet, bookmark, reader settings: five `Button`s. The audio-error card above it stays the RN
  `ErrorCard`.
- **The surah header (ornament, Arabic name, info button, basmala) stays React Native.** It is
  the list's header and scrolls with the Quran text, so it is part of the text surface, not the
  chrome.

Each overlay keeps the size the RN version has (header 44 pt, pill 56 pt, toolbar 64 pt), so the
list's padding and scroll offsets do not change.

## 4. The sheets

- **`PlaybackSheetSwift.tsx`**: the position line, a reciter button, the five play-range options,
  the custom-range steppers, the speed slider, the repeat chips, the primary button. The speed
  slider reuses `src/ui/native/Slider.tsx` as-is (it already renders natively on iOS). The chip
  rows (play range, speed, repeat × 2) need one new shared component, **`SwiftChips.tsx`**:
  a horizontal `ScrollView` of `Button`s styled as pills, `chipOn`/`outlined` by selection — the
  native counterpart to `src/ui/Chips.tsx`, same props (`label`, `options`, `value`, `onChange`).
  The custom-range steppers are plain `Button`+`Text` rows, same shape as the RN version.
- **`ReciterSheetSwift.tsx`**: a native `List` of reciters (radio selection via a checkmark).
- **`SurahInfoSheetSwift.tsx`**: names, verse count, revelation place — plain `Text`.
- **`MapSheetSwift.tsx`**: a `Picker` (segmented, Surah/Juz) over a native `List` of 114 or 30
  rows. 114 rows is well within what SwiftUI's `List` virtualizes natively; no RN hosting needed.

## 5. Data and state

Nothing changes here. Every hook the Reader chrome reads (`usePlayAction`, `useAudioClock`,
`usePlayer`, `usePlayRange`, `useReaderSettings`, `useReadingStats`, `useChapters`, `useVerses`,
`useReciters`) stays exactly as Phase 4 built it. This spec is a presentation-layer swap, not a
data change — the fallback and the native screen read the same hooks, so there is exactly one
source of truth for state on both platforms.

## 6. Testing

The existing `jest.setup.ts` mock of `@expo/ui/swift-ui` covers the primitives this needs
(`Button`, `Text`, the stacks, `ScrollView`, `List`, `Picker`, `ProgressView`, `Circle`); where one
is missing or too thin to drive, the mock is extended in that one file. Each new native component gets
the same two-layer test strategy already used for the four tabs: a route test (mocking
`swiftUIScreens` true) exercising the mocked native tree exactly as the RN version is tested
today, plus the existing `fidelity.test.tsx` gains cases for anything this introduces that the
four tabs didn't already need (the chip row, the progress view with its marker, `SwiftSheet`).

## 7. Out of scope, and why

- **Practice's screens** (the quiz, words by surah, the length sheet, all words): a second spec
  and plan, after this one ships and is checked on a device.
- **The Quran text itself, and the surah header that scrolls with it**: stay React Native (§1.1, §3). Rebuilding word-wrap, the repeat ring and
  the highlight fade natively was considered and declined — no SwiftUI primitive reproduces the
  Reader's RTL word-flow layout, and the risk of a worse result for no visible gain was judged
  not worth it.
- **A native audio engine**: unchanged. `usePlayer` (`expo-audio`) stays exactly as it is; this
  spec only changes what draws its state.

## 8. Execution

One plan, in this order (each task ends green and device-checkable in isolation where the task
boundary allows):

1. `SwiftSheet` and `SwiftChips`, with fidelity tests.
2. `ReaderHeaderSwift`, `AudioPillSwift` and `ReaderToolbarSwift`, switched in by `ReaderScreen.tsx`
   on `swiftUIScreens()`.
3. `PlaybackSheetSwift` and `ReciterSheetSwift`.
4. `SurahInfoSheetSwift` and `MapSheetSwift`.
5. Docs, the full gate, and the device checklist.

**Device gate:** task 2 is checked on the iPhone and iPad before tasks 3 to 5 are treated as
done, because small SwiftUI hosts floating over a scrolling list (touch pass-through around
them, glass over moving text) are the unproven part.

**Rulings made while building (2026-11-13):** lists in sheets are `ScrollView` + `LazyVStack` (as
Read home, already device-checked), not `List`; the header keeps the React Native glass bar as its
surface and hosts only its buttons natively; the native pill has no marker dot; the reader
settings sheet stays React Native; the SwiftUI playback sheet uses the SwiftUI `Slider` directly.

**Fidelity check:** as every SwiftUI screen before it — rendered against the existing RN screen
at the same size, checked for spacing, colour and type, and only called done once it matches.
