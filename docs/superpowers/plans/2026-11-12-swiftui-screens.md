# SwiftUI screens — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the four tab screens (Today, Read home, Settings, Practice) as full SwiftUI screens on iOS through `@expo/ui/swift-ui`, keeping the current React Native screens as the Android/web/jest fallback (spec §4.6).

**Architecture:** One `Host` per screen (`SwiftScreen`: `NavigationStack` → `ScrollView` → `VStack`, native large title, toolbar, pull to refresh). Data hooks are unchanged; screen files only present. Drawings that SwiftUI cannot make (river, sky, drops, star sky, Quran text) are React Native views hosted with `RNHostView`. A runtime switch (`swiftUIScreens()`) picks the SwiftUI screen on iOS and the existing screen elsewhere. Today ships first and is checked on the devices before the other three.

**Tech Stack:** Expo SDK 58, `@expo/ui` 58.0.27 (`swift-ui` + `swift-ui/modifiers`), expo-router 58, `@tanstack/react-query`, react-native-svg (hosted), jest + RNTL v14 with the `jest.setup.ts` mocks.

**Spec:** `docs/superpowers/specs/2026-11-11-sand-redesign-design.md` — §4.6 (binding), §6.1 (Read home content), §6.5 (Practice content), §6.6 (Settings content), §4.4 (performance), §8 (reading data, shipped by the Phase 3 plan's Tasks 1–2).

## Global Constraints

Those of the Phase 1c/2/3 plans apply unchanged (Expo Go only; tokens only; copy in `copy.ts`; no `prettier --write` on existing `mobile/` files; RNTL v14 — `await render`, `await fireEvent`, `await renderHook`, `await unmount`; the gate `npx jest` / `npx tsc --noEmit` / `npx eslint .` in `mobile/`; commit identity and trailer; never stage `supabase/config.toml`; no component named after a JS global; no per-frame JS scroll hops, no looping animation). SwiftUI additions:
- Every SwiftUI component used must be exported by `@expo/ui/swift-ui` **and** mocked in `jest.setup.ts` with a plain view that keeps role, label, selection and press.
- Every tappable SwiftUI element carries `accessibilityLabel(...)`; every `Gauge`/`ProgressView` carries one too.
- Fonts only through `swiftFont(token, size)`; colours only from `useJariya()`.
- A SwiftUI screen never imports a React Native `Text`/`Pressable` except inside an `RNHostView` child.

## Rulings written into this plan

- **Switch, not platform files:** each `app/(tabs)/<tab>.tsx` keeps its React Native body as a named export and its default export becomes `swiftUIScreens() ? <XSwift/> : <XNative/>`. (expo-router platform route files would hide the fallback from tests.)
- **Shared logic is extracted, not duplicated:** the session button's label/press (`useSessionAction`), the root-of-the-day card's data (`useRootOfTheDayCard`), the memorize card's numbers (`useMemorizeSummary`), the reflection text (`useReflectionText`, exists), the stream fill and paths (`streamFill`, `continuePath`, `whereLabel`, exist). The React Native cards call the same hooks after the refactor.
- **Large title** is SwiftUI's (`navigationTitle` + `navigationBarTitleDisplayMode('large')`); the time-of-day line of Today becomes the first row of content. The Sand display font is not applied to the navigation title (no API for it); the display font is used on card titles.
- **Bottom clearance** is a trailing `Spacer` of height `useTabContentInset() + insets.bottom + 16` inside the `VStack`, because the `Host` is not a `UIScrollView` the tab bar can inset automatically.
- **Pull to refresh** wraps the refetches in `try/finally` and always resolves, so the SwiftUI spinner never hangs on a failed refetch.
- **Glass on cards** only when `useGlassOn()` and `liquidGlassAvailable()`; otherwise a solid `card` background with a `cardBorder` stroke.
- **Read home (Phase 3 §6.1) is built here, in SwiftUI only.** Hizb/Page segments stay deferred to Phase 4; bookmark = saved place; mic hidden; "See progress" omitted; the per-surah subtitle rule and the "Completed" rule from the Phase 3 plan stand.
- **Settings "Reading counter" and "Qur'an completion"** become real rows in both the SwiftUI and the React Native Settings (live subtitle, open `/read`).

## Review Focus

1. A font family that does not resolve on the device (e.g. the registered name differs from the file's PostScript name) must fall back to the system font without a crash — the device check after Task 2 covers it; `swiftFont` always passes a size so the fallback is legible. — Task 1 test pins the modifier shape; Task 2 device gate.
2. The last card on Today must clear the tab bar and the now-playing pill on iPhone and iPad. — Task 2 test asserts the trailing spacer height equals `useTabContentInset() + insets.bottom + 16`.
3. Taps inside hosted React Native views (switching learner on the river, tapping a star) still fire. — Task 2/5 tests press through the `RNHostView` mock; device gate for the real thing.
4. Pull to refresh when a refetch rejects: the handler resolves, no unhandled rejection, the error card appears. — Task 2 test.
5. VoiceOver: the stream ring reads "N of M ayat read"; every button reads its label; coming-soon rows are not buttons. — Tasks 2/4 tests.

---

### Task 1: The SwiftUI foundation and the jest mocks

**Files:**
- Create: `mobile/src/ui/swift/available.ts`, `mobile/src/ui/swift/type.ts`, `mobile/src/ui/swift/SwiftScreen.tsx`, `mobile/src/ui/swift/SwiftCard.tsx`, `mobile/src/ui/swift/SwiftButton.tsx`, `mobile/src/ui/swift/SwiftStatus.tsx`, `mobile/src/ui/swift/index.ts`
- Modify: `mobile/jest.setup.ts` (the `@expo/ui/swift-ui` mock)
- Test: `mobile/src/ui/swift/__tests__/foundation.test.tsx`

**Interfaces:**
- `available.ts`: `export function swiftUIScreens(): boolean` → `Platform.OS === 'ios'`.
- `type.ts`: `export type SwiftFontToken = keyof typeof type` (from `src/theme/type.ts`); `export function swiftFont(token: SwiftFontToken, size: number): ModifierConfig` → `font({ family: type[token], size })`.
- `SwiftScreen.tsx`: `export function SwiftScreen({ title, trailing, onRefresh, background, testID, children }: { title: string; trailing?: ReactNode; onRefresh?: () => Promise<void>; background?: ReactNode; testID?: string; children: ReactNode })` — renders `<View style={{ flex: 1, backgroundColor: j.bg }}>{background}<Host style={{ flex: 1 }} useViewportSizeMeasurement colorScheme seedColor={j.accent} testID><NavigationStack><ScrollView modifiers={[navigationTitle(title), navigationBarTitleDisplayMode('large'), scrollContentBackground('hidden'), ...(onRefresh ? [refreshable(onRefresh)] : [])]}><VStack alignment="leading" spacing={16} modifiers={[padding({ horizontal: margin })]}>{children}<Spacer minLength={bottomClearance}/></VStack>{trailing && <Toolbar><ToolbarItem placement="topBarTrailing">{trailing}</ToolbarItem></Toolbar>}</ScrollView></NavigationStack></Host></View>` where `margin = useLayout().margin` and `bottomClearance = useTabContentInset() + useSafeAreaInsets().bottom + 16`. Also `export function ProfileToolbarButton()`: a `Button` with the learner's initial (`copy`-free, as `ProfileButton` computes it), `accessibilityLabel('Profile and settings')`, `buttonStyle('glass')` falling back to `'bordered'` off iOS 26, `buttonBorderShape('circle')`, `onPress → router.navigate('/settings')`.
- `SwiftCard.tsx`: `export function SwiftCard({ onPress, label, testID, children }: { onPress?: () => void; label?: string; testID?: string; children: ReactNode })` — `VStack alignment="leading" spacing={8}` with `padding(20)`, `frame({ maxWidth: Infinity, alignment: 'leading' })`, glass or solid background per the ruling, `cornerRadius(24)`, `strokeBorder({ content: j.cardBorder, lineWidth: 1 })` when solid; when `onPress` is set adds `onTapGesture(onPress)`, `accessibilityAddTraits(['button'])` and `accessibilityLabel(label)`.
- `SwiftButton.tsx`: `export function SwiftButton({ label, onPress, variant = 'filled', systemImage, disabled }: { label: string; onPress: () => void; variant?: 'filled' | 'outlined'; systemImage?: SFSymbol; disabled?: boolean })` — `Button` + `buttonStyle(variant === 'filled' ? 'borderedProminent' : 'bordered')` + `buttonBorderShape('capsule')` + `controlSize('large')` + `tint(variant === 'filled' ? j.buttonFill : j.ink)` + `accessibilityLabel(label)` + `disabled(disabled)`; the label `Text` uses `swiftFont('uiSemiBold', 17)` and `foregroundStyle(variant === 'filled' ? j.buttonInk : j.ink)`.
- `SwiftStatus.tsx`: `export function SwiftLoading({ label }: { label: string })` → `ProgressView` with `accessibilityLabel(label)`; `export function SwiftError({ error, onRetry }: { error: Error; onRetry: () => void })` → `ContentUnavailableView title={copy.errorTitle} systemImage="exclamationmark.triangle" description={describeError(error)} actions={<SwiftButton label={copy.retry} variant="outlined" onPress={onRetry}/>}` — `describeError` is whatever `ErrorCard` uses for its message; export it from `ErrorCard.tsx` if it is not already (check `copy.ts` for `retry`/`errorTitle` keys and add them if missing).
- `jest.setup.ts`: the `@expo/ui/swift-ui` mock adds — `ScrollView`, `VStack`, `HStack`, `ZStack`, `Spacer`, `Section`, `List`, `Label`, `Divider`, `NavigationStack`, `Toolbar`, `ToolbarItem`, `GlassEffectContainer`, `RNHostView`, `Circle`, `Capsule` as plain `View`s (children rendered); any mocked view whose `modifiers` include an `onTapGesture` entry renders as a `Pressable` with `accessibilityRole="button"` and the `accessibilityLabel` modifier's value; `Button` → `Pressable` (`accessibilityRole="button"`, label from the `accessibilityLabel` modifier or `label` prop, `onPress`, `disabled` from the `disabled` modifier); `Image` → `View testID={\`symbol-${systemName}\`}`; `Gauge`/`ProgressView` → `View accessibilityRole="progressbar"` with `accessibilityValue={{ now: value }}` and the label; `ContentUnavailableView` → `View` rendering `title`, `description` as `Text` and `actions`; `Toggle`/`Switch` → `Switch`; `Picker` unchanged; `LazyVStack` with `LazyVStack.ForEach = ({ data, children }) => data.map((item, index) => children({ item, index }))`; `Text` renders `children` and exposes `modifiers` as a prop (so tests can read fonts/colours). The modifiers mock already returns `{ $type, params }`; keep `tag` as is.

- [ ] **Step 1: Failing tests** — `foundation.test.tsx`: `swiftFont('display', 22)` equals `font({ family: 'Fraunces-SemiBold', size: 22 })`; `SwiftScreen` renders the title (`navigationTitle` modifier on the scroll view is visible through props), its children, the trailing toolbar button, and a trailing spacer of `contentInset + bottom + 16` (mock `useTabContentInset` → 76 and `SafeAreaProvider` insets bottom 34 → `minLength 126`); `SwiftButton` is a button named by its label and calls `onPress`, `disabled` blocks the press; `SwiftCard` with `onPress`/`label` is a button named `label`, without is not; `SwiftError` shows the message and a Retry button that calls `onRetry`; `SwiftLoading` is a progressbar.
- [ ] **Step 2: Run** `npx jest src/ui/swift` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** (mocks first, then the modules).
- [ ] **Step 4: Run** `npx jest src/ui/swift src/ui/native __tests__/app/settings-screen.test.tsx` — PASS (the Picker mock still drives the segmented controls).
- [ ] **Step 5: Commit** `feat(mobile): SwiftUI screen foundation — SwiftScreen, SwiftCard, SwiftButton, status views, jest mocks`

---

### Task 2: Today in SwiftUI (device gate after this task)

**Files:**
- Create: `mobile/src/screens/today/TodaySwift.tsx`, `mobile/src/screens/today/YourStreamSwift.tsx`, `mobile/src/screens/today/cards.tsx` (`RootOfTheDaySwift`, `MemorizeSwift`, `ReflectionSwift`, `WeekLineSwift`), `mobile/src/features/session/useSessionAction.ts`, `mobile/src/features/roots/useRootOfTheDayCard.ts`, `mobile/src/features/today/useMemorizeSummary.ts`
- Modify: `mobile/app/(tabs)/today.tsx` (body → `export function TodayNative()`, default export = the switch), `mobile/src/features/session/SessionButton.tsx` (uses `useSessionAction`), `mobile/src/features/roots/RootOfTheDayCard.tsx` (uses `useRootOfTheDayCard`), `mobile/src/features/today/MemorizeCard.tsx` (uses `useMemorizeSummary`), `mobile/README.md` ("## SwiftUI screens" section)
- Test: `mobile/__tests__/app/today.test.tsx` (mock `swiftUIScreens` → false so it keeps testing the React Native screen), new `mobile/__tests__/app/today-swift.test.tsx`, `mobile/src/features/session/__tests__/*` (existing SessionButton tests still pass)

**Interfaces:**
- `useSessionAction(learnerId: string, portion: DailyPortionSlice | null, dueCount: number): { label: string; press: () => void }` — exactly the label and press logic now inside `SessionButton`.
- `useRootOfTheDayCard(): { status: 'hidden' } | { status: 'loading' } | { status: 'ready'; letters: string; meaning: string; words: string; open: () => void; a11yLabel: string }` — the card's current derivations (`letters` spaced, `meaning` joined with " · ", `words` glosses joined, `open` pushes `/root/<letters>`).
- `useMemorizeSummary(): { status: 'hidden' } | { status: 'loading' } | { status: 'error'; error: Error; retry: () => void } | { status: 'ready'; juz: number; memorized: number; total: number }`.
- `TodaySwift()` — the same hooks and derivations as `TodayNative` (copy them; do not import the React Native component), rendered as: `SwiftScreen title={copy.riverTitle[band]} trailing={<ProfileToolbarButton/>} onRefresh={refresh} background={<Sky band={band}/>} testID="today-swift"`; first row `Text` `${BAND_LABEL[band]} · ${weekday}` (`swiftFont('uiMedium', 13)`, `j.soft`) — move `BAND_LABEL`/`WEEKDAYS` to `src/features/today/bands.ts` and import them in both headers; then the river: `me` failed → `SwiftError`; not settled → `SwiftLoading`; else `<RNHostView matchContents={{ vertical: true }}><RiverView …same props… /></RNHostView>`; then `SwiftButton label={action.label} onPress={action.press}` when the session button's conditions hold; then `YourStreamSwift`; then `WeekLineSwift` (`HStack`: `Text copy.familyWeek(weekAyat)` when known, `Spacer`, `<RNHostView><WeekDrops days/></RNHostView>`); then `RootOfTheDaySwift`, `MemorizeSwift`, `ReflectionSwift`.
- `YourStreamSwift({ learnerId, state, error, onRetry, dueCount })` — same props as `YourStreamCard`; `error` → `SwiftError`; no state → `SwiftLoading`; no fill → `SwiftCard` with `copy.noGoal` and `SwiftButton copy.setGoal → /family/${learnerId}` (+ Review); else `SwiftCard` with `HStack`: `Gauge value={done} min={0} max={goal} modifiers={[gaugeStyle('accessoryCircularCapacity'), tint(j.accent), accessibilityLabel(\`${done} of ${goal} ${copy.unitLabel(goal, unit)} read\`)]}` + `VStack` (title `swiftFont('display', 20)`, `where` `swiftFont('ui', 14)` in `j.soft`), then `HStack` of `SwiftButton copy.continueReading → target ?? '/read'` and, when `dueCount > 0`, `SwiftButton variant="outlined" copy.review(dueCount) → /review`. Haptics `select` before each navigation as now.
- `cards.tsx`: `RootOfTheDaySwift` — `SwiftCard onPress label` with `copy.rootOfTheDay` (`swiftFont('uiSemiBold', 12)`, `j.soft`), the letters (`swiftFont('display', 28)`), meaning (`swiftFont('ui', 16)`), words (`swiftFont('ui', 14)`, `j.muted`); hidden/loading per the hook. `MemorizeSwift` — `SwiftCard`: "Memorize" eyebrow in `j.accent`, `${memorized} / ${total}` (`swiftFont('display', 28)`), `Juz N`. `ReflectionSwift` — `SwiftCard`: "Reflection of the day" eyebrow, `<RNHostView matchContents={{ vertical: true }}><Text style={{ fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 52, textAlign: 'center', writingDirection: 'rtl', color: j.ink }}>{arabic}</Text></RNHostView>`, the translation (`swiftFont('reading', 16)`), the credit (`swiftFont('ui', 13)`, `j.muted`).
- `today.tsx`: `export default function Today() { return swiftUIScreens() ? <TodaySwift /> : <TodayNative />; }`.

- [ ] **Step 1: Failing tests** — `today-swift.test.tsx` (same mocks as `today.test.tsx`, `Platform.OS = 'ios'`): titles by band; a `testID="river"` view inside the host and pressing another stream switches learner; "No daily goal yet" + Set a daily goal → `/family/<id>`; "6 ayat until your stream joins" + Continue reading → last reader path; Review N shown/hidden; `/me` failure → one Retry button; the week line text; root card opens `/root/…`; memorize numbers; reflection Arabic + translation; pull to refresh (call the `refreshable` modifier's handler from the scroll view's `modifiers`) refetches and resolves even when one refetch rejects; the trailing spacer height. `today.test.tsx`: add `jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }))` at the top; all existing cases still pass.
- [ ] **Step 2: Run** `npx jest __tests__/app/today-swift.test.tsx __tests__/app/today.test.tsx` — Expected: FAIL (new file) / PASS (old).
- [ ] **Step 3: Implement**; extract the three hooks and re-point the React Native cards at them.
- [ ] **Step 4: Run** `npx jest __tests__/app/today-swift.test.tsx __tests__/app/today.test.tsx src/features/session src/features/roots src/features/today` — PASS; `npx tsc --noEmit`; `npx eslint .`.
- [ ] **Step 5: Commit** `feat(mobile): Today in SwiftUI (iOS), React Native screen kept as the fallback`
- [ ] **Step 6: Device gate.** Restart Metro clean (`--clear`), ask the user to open Today on the iPhone and iPad and report: fonts, large title collapse, river taps, bottom clearance, pull to refresh, dark mode. Fix what they report before Task 3; ledger every finding.

---

### Task 3: Read home in SwiftUI (spec §6.1 on Phase 3's data)

**Files:**
- Create: `mobile/src/screens/read/ReadSwift.tsx`, `mobile/src/screens/read/StatsStripSwift.tsx`, `mobile/src/screens/read/ContinueSwift.tsx`, `mobile/src/screens/read/SurahRowSwift.tsx`, `mobile/src/features/read/weekDays.ts`, `mobile/src/features/read/surahSubtitle.ts`
- Modify: `mobile/app/(tabs)/read.tsx` (switch; body → `ReadNative`), `mobile/src/copy.ts`, `mobile/app/(tabs)/settings.tsx` (Reading counter / Qur'an completion rows real), `mobile/README.md`
- Test: `mobile/__tests__/app/read-swift.test.tsx`, `mobile/src/features/read/__tests__/helpers.test.ts`, `mobile/__tests__/app/read.test.tsx` (mock `swiftUIScreens` false), `mobile/__tests__/app/settings-screen.test.tsx`

**Interfaces:**
- `copy.ts` adds: `readTitle: 'The Holy Qur’an'`, `continueReading` exists — add `continueReadingLabel: 'Continue reading'` only if `copy.continueReading` is not that text; `statStreak: 'Streak'`, `statPoints: 'Points'`, `statTime: 'Time read'`, `statCompleted: 'Completed'`, `verseAt: (n) => \`Verse ${n}\``, `continueFromVerse: (n) => \`Continue from Verse ${n}\``, `versesPlace: (n, place) => \`${n} verses · ${place === 'madinah' ? 'Madinah' : 'Makkah'}\``, `completedVerses: (n) => \`Completed · ${n} verses\``, `readToday: 'Today'`, `readYesterday: 'Yesterday'`, `savedPlace: 'Saved place'`, `noPoints: '—'`, `pointsSuffix: ' points'`, `ofAyat: (read, total) => \`${read.toLocaleString()} of ${total.toLocaleString()} ayat\``.
- `weekDays.ts`: `export type WeekDay = { date: string; status: 'done' | 'today' | 'rest' | 'missed'; letter: string; name: string }`; `export function weekDays(history: DailyPortionDay[] | undefined, today = localDate()): WeekDay[]` (7 entries oldest first; `letter` = narrow weekday, `name` = long weekday).
- `surahSubtitle.ts`: `export function surahSubtitle(c: Chapter, read: ChapterRead | undefined): { text: string; verse: number | null; fraction: number }` — `read` undefined or `read.read === 0` → `versesPlace`, verse null, 0; `read.read >= c.versesCount` → `completedVerses`, verse null, 1; else `continueFromVerse(min(read.lastVerse + 1, c.versesCount))`, that verse, `read.read / c.versesCount`. `export function relativeDay(date: string, today = localDate()): string`.
- `StatsStripSwift({ streak, week, points, seconds, ayatRead })` — `ScrollView axes="horizontal" showsIndicators={false}` on phones / `HStack` on tablets of five `SwiftCard`s: streak (`Image systemName="flame.fill"` in `j.flame`), week (`HStack` of 7 `ZStack`s: `Circle` 28 pt filled `j.teal` with `Image systemName="checkmark"` in `j.card` for done; stroked `j.ink` with the letter for today; `j.sand` with the letter in `j.soft` otherwise; each `accessibilityLabel(\`${name}, ${status}\`)`), points (`Image "sparkle"` in `j.goldText`, `formatCompact(points)` or `copy.noPoints`), time (`"clock"`, `formatDuration`), completed (`"book"`, `formatPercent(ayatRead, TOTAL_AYAT)`); values `swiftFont('uiSemiBold', 17)` `lineLimit(1)`, captions `swiftFont('ui', 12)` `j.muted`.
- `ContinueSwift({ items, onOpen })` with `items: { chapter: Chapter; verse: number; when: string }[]` — a `Text copy.continueReading` label then `ScrollView axes="horizontal"` of `SwiftCard onPress label` sized `frame({ width: isTablet ? 280 : 240, height: isTablet ? 96 : 88 })`, `ZStack(alignment 'bottomTrailing')` with the big faint number (`swiftFont('display', 64)`, `j.goldFaint`, `offset({ x: 8, y: 22 })`) behind an `HStack` of the star badge (`ZStack`: `Image "seal.fill"` 36 pt `j.goldBadge` + number `swiftFont('uiSemiBold', 13)`), name, `${copy.verseAt(verse)} · ${when}`.
- `SurahRowSwift({ chapter, read, onOpen })` — `HStack`: star badge, `VStack`(name `swiftFont('uiSemiBold', 17)`, subtitle `swiftFont('ui', 13)` in `j.goldText`), `Spacer`, `Gauge value={fraction} modifiers={[gaugeStyle('accessoryCircularCapacity'), tint(j.ink), frame({ width: 40, height: 40 }), accessibilityLabel(\`${name}, ${pct} percent\`)]}`; `onTapGesture(onOpen)`, `accessibilityLabel(\`${chapter.id}. ${name}, ${subtitle}\`)`; `Divider` between rows.
- `ReadSwift()` — `SwiftScreen title={copy.readTitle} trailing={<HStack>bookmark Button (systemImage "bookmark", disabled without a saved place, opens it) · search Button (systemImage "magnifyingglass" → router.navigate('/search')) · ProfileToolbarButton</HStack>}`; body: `StatsStripSwift` (streak from `useDailyPortion`, `weekDays(useDailyPortionHistory(id, 7).data)`, stats from `useReadingStats`), `ContinueSwift` (from `recentReads(stats)` joined to `useChapters`, hidden when empty), `Picker` segmented Surah/Juz (`pickerStyle('segmented')`, `accessibilityLabel(copy.read)`), then `LazyVStack.ForEach` over chapters (`SurahRowSwift`) or juzs (`HStack` star badge + `Juz N` + `Starts at c:v`, `onTapGesture` → reader). Chapters loading → `SwiftLoading`; error → `SwiftError`.
- `settings.tsx` (both screens, this task does the React Native one; Task 4 the SwiftUI one): Reading counter row → subtitle `formatCompact(points ?? 0) + copy.pointsSuffix` when stats are loaded, `onPress → router.navigate('/read')`; Qur'an completion row → subtitle `${formatPercent(ayatRead, TOTAL_AYAT)} · ${copy.ofAyat(ayatRead, TOTAL_AYAT)}`, same press.

- [ ] **Step 1: Failing tests** — `helpers.test.ts`: `weekDays` statuses/letters with a fixed today; `surahSubtitle` three cases incl. the cap at `versesCount`; `relativeDay`. `read-swift.test.tsx` (mock queries, `useReadingStats`, `useDailyPortionHistory`, `useReaderPosition`): title; strip shows streak, `12%`, `—` when points null; continue card opens `/reader/1?verse=3`; the Picker switches to Juz; surah rows' subtitles and gauges (unread / partial / completed) and their reader paths; bookmark disabled with no saved place, pushes it when present. `read.test.tsx`: mock `swiftUIScreens` false. `settings-screen.test.tsx`: the two rows navigate to `/read` and show live subtitles.
- [ ] **Step 2: Run** the three — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** them plus `npx tsc --noEmit`, `npx eslint .` — clean.
- [ ] **Step 5: Commit** `feat(mobile): the Read home in SwiftUI — stats strip, continue cards, surah rows with rings`

---

### Task 4: Settings in SwiftUI

**Files:**
- Create: `mobile/src/screens/settings/SettingsSwift.tsx`
- Modify: `mobile/app/(tabs)/settings.tsx` (switch; body → `SettingsNative`), `mobile/README.md`
- Test: `mobile/__tests__/app/settings-swift.test.tsx`, `mobile/__tests__/app/settings-screen.test.tsx` and `settings.test.tsx` (mock `swiftUIScreens` false)

**Interfaces:**
- `SettingsSwift()` — `SwiftScreen title="Settings"` whose body is: the Share banner as a `SwiftCard` tinted `j.washes.banner[0]` (title `swiftFont('display', 22)`, body, `SwiftButton copy.shareButton systemImage="square.and.arrow.up" → shareJariya()`); then one `SwiftCard` per group (Reading, Community, About Jariya, Profile) with a group title `Text` (`swiftFont('uiMedium', 14)`, `j.soft`) above it, each row an `HStack` 56 pt: `Image systemName` from `SF[icon]` in `j.goldText` (muted for coming soon), `VStack`(label `swiftFont('ui', 17)`, subtitle `swiftFont('ui', 14)` `j.muted`), `Spacer`, trailing (`Image "chevron.right"` in `j.gold` for pressable rows; a `Switch`/`Toggle` for Reduce glass), `Divider` between rows (`padding({ leading: 54 })`); the Theme and Mode rows are followed by the existing `Picker` segmented controls (`pickerStyle('segmented')`); coming-soon rows have no tap gesture and `accessibilityLabel("<label>, Coming soon")`; the same route targets as `settings.tsx`. Reading counter / Qur'an completion rows per Task 3's rule.

- [ ] **Step 1: Failing tests** — `settings-swift.test.tsx`: the banner's Share calls `Share.share`; Reader → `/reader/settings`; Profile → `/account/profile`; a coming-soon row is not a button and reads "Notifications, Coming soon"; the Theme picker changes `family`; Reduce glass toggle flips the setting; Reading counter shows `1.2k points` and opens `/read`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the settings suites, `tsc`, `eslint` — clean.
- [ ] **Step 5: Commit** `feat(mobile): Settings in SwiftUI`

---

### Task 5: Practice in SwiftUI

**Files:**
- Create: `mobile/src/screens/practice/PracticeSwift.tsx`
- Modify: `mobile/app/(tabs)/memorize.tsx` (switch; body → `MemorizeNative`), `mobile/README.md`, spec §11 (3s shipped)
- Test: `mobile/__tests__/app/memorize-swift.test.tsx`, `mobile/__tests__/app/memorize.test.tsx` (mock `swiftUIScreens` false)

**Interfaces:**
- `PracticeSwift()` — `SwiftScreen title="Practice"`: `/me` failed → `SwiftError`; no learner → `SwiftCard` "Add a profile in Family to track memorization."; else a header `SwiftCard` with a `Gauge value={memorized} min={0} max={total}` (`gaugeStyle('accessoryCircular')`, 96 pt, `tint(j.tealGraphic)`, label "N of M ayat memorized") beside `Text` "Memorized" / counts; an `HStack` of three stat cards (Memorized, Learning, Due today — the `SummaryChips` numbers from `useHifzSummary` and `useHifzDue`); the target card (`TargetCard` logic: set target → `/family/<id>`, or the target line); the star sky in a `SwiftCard` with its caption and `<RNHostView matchContents={{ vertical: true }}><QuranSky …/></RNHostView>`, gated by `useFirstFocus()` like the React Native screen; `SwiftButton copy.review(due) → /review` when due > 0, `variant="outlined"`.

- [ ] **Step 1: Failing tests** — `memorize-swift.test.tsx`: `/me` error → Retry; no learner → the hint; the gauge's label and the three counts; the sky appears on first focus only; a star press navigates to `/memorize/surah/<n>`; Review N when due.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full gate (`npx jest`, `npx tsc --noEmit`, `npx eslint .`, `npx expo export --platform ios`) — clean.
- [ ] **Step 5: Commit** `feat(mobile): Practice in SwiftUI`

---

## Self-review

- **Spec coverage (§4.6):** Host/NavigationStack/large title/toolbar/refresh (T1), fonts (T1), cards/buttons/gauges (T1–T3), hosted React Native drawings (T2, T5), loading/error views (T1), jest mocks (T1), Today first with a device gate (T2), Read home content per §6.1 (T3), Settings per §6.6 (T4), Practice per §6.5's header/stats/sky (T5; the vocabulary quiz is Phase 5).
- **Types:** `SwiftScreen`/`SwiftCard`/`SwiftButton`/`SwiftLoading`/`SwiftError` defined in T1 and used by name in T2–T5; `useSessionAction`/`useRootOfTheDayCard`/`useMemorizeSummary` defined in T2; `weekDays`/`surahSubtitle`/`relativeDay` in T3; `ChapterRead`/`ReadingStats`/`formatCompact`/`formatDuration`/`formatPercent`/`recentReads`/`chapterReads` come from the shipped Phase 3 Task 2.
- **Review Focus:** each line names its test or the device gate.
- **Proportion:** five tasks, signatures and pinned values only.
