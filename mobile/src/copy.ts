import type { ShelfKey } from "./features/adhkar/shelves";
import { t } from "./i18n/store";
import {
  plainKeys,
  type MessageKey,
  type PlainKey,
} from "./i18n/generated/catalog";

type Unit = "ayahs" | "pages" | "juz" | "minutes";

/** A JSON array in shared/strings, flattened by the generator to "key.0", "key.1", … */
const list = (key: string, n: number) =>
  Array.from({ length: n }, (_, i) => t(`${key}.${i}` as MessageKey));

/** The entries that shape their text: counts, names, lists and groups. Plain strings need no entry. */
const shaped = {
  daysCount: (n: number) => t("daysCount", { n }),
  daysUnit: (n: number) => t("daysUnit", { n }),
  firstLessonCard: (min: number) => t("firstLessonCard", { min }),
  nextLessonCard: (min: number) => t("nextLessonCard", { min }),
  learnerSince: (gregorian: string, hijri: string) =>
    t("learnerSince", { gregorian, hijri }),
  khatmahRead: (read: number) => t("khatmahRead", { read }),
  khatmahRemaining: (n: number) => t("khatmahRemaining", { n }),
  khatmahLabel: (complete: number, read: number) =>
    t("khatmahLabel", { complete, read }),
  progressShow: (title: string) => t("progressShow", { title }),
  progressHide: (title: string) => t("progressHide", { title }),
  amountPerDay: (amount: string) => t("amountPerDay", { amount }),
  greeting: (name: string) =>
    name.trim() ? t("greeting", { name: name.trim() }) : t("greetingNoName"),
  todayGoal: (done: number, goal: number, unit: Unit) =>
    t("todayGoal", { done, goal, unit }),
  streakDays: (n: number) => t("streakDays", { n }),
  longest: (n: number) => t("longest", { n }),
  streamToGo: (n: number, unit: Unit = "ayahs") => t("streamToGo", { n, unit }),
  unitLabel: (n: number, unit: Unit) => t("unitLabel", { n, unit }),
  flowedIntoRiver: (n: number, unit: Unit = "ayahs") =>
    t("flowedIntoRiver", { n, unit }),
  portionReadToday: (n: number, unit: Unit = "ayahs") =>
    t("portionReadToday", { n, unit }),
  allStreamsFlowed: (n: number) => t("allStreamsFlowed", { n }),
  quranSelfLockAppsCount: (n: number) => t("quranSelfLockAppsCount", { n }),
  quranSelfLockCategoriesCount: (n: number) =>
    t("quranSelfLockCategoriesCount", { n }),
  quranSelfLockWebsitesCount: (n: number) =>
    t("quranSelfLockWebsitesCount", { n }),
  quranSelfLockStatusBefore: ({ time }: { time: string }) =>
    t("quranSelfLockStatusBefore", { time }),
  childLoginEmailLine: ({ email }: { email: string }) =>
    t("childLoginEmailLine", { email }),
  childLoginNameLine: ({ name }: { name: string }) =>
    t("childLoginNameLine", { name }),
  quranLockParentLocking: ({ device }: { device: string }) =>
    t("quranLockParentLocking", { device }),
  quranLockParentLockingIphone: ({ device, strength }: { device: string; strength: string }) =>
    t("quranLockParentLockingIphone", { device, strength }),
  quranLockParentLastCheckin: ({ time }: { time: string }) =>
    t("quranLockParentLastCheckin", { time }),
  quranLockParentUse: ({ label }: { label: string }) =>
    t("quranLockParentUse", { label }),
  quranLockParentUnlockedUntil: ({ time }: { time: string }) =>
    t("quranLockParentUnlockedUntil", { time }),
  quranLockParentRemove: ({ label }: { label: string }) =>
    t("quranLockParentRemove", { label }),
  quranLockParentSetupOnPhoneTitle: ({ name }: { name: string }) =>
    t("quranLockParentSetupOnPhoneTitle", { name }),
  quranLockParentAppsOnPhone: ({ name }: { name: string }) =>
    t("quranLockParentAppsOnPhone", { name }),
  quranLockParentOpenUntil: ({ time }: { time: string }) =>
    t("quranLockParentOpenUntil", { time }),
  quranChildStatusOn: ({ strength }: { strength: string }) =>
    t("quranChildStatusOn", { strength }),
  quranSelfLockUnlocksLeft: (n: number) =>
    t("quranSelfLockUnlocksLeft", { n }),
  quranSelfLockShieldEarly: (n: number) =>
    t("quranSelfLockShieldEarly", { n }),
  waitingFor: (names: string[]) =>
    names.length === 1
      ? t("waitingForOne", { name: names[0] })
      : names.length === 2
        ? t("waitingForTwo", { first: names[0], second: names[1] })
        : t("waitingForMany", { n: names.length }),
  ripples: (n: number) => t("ripples", { n }),
  readRange: (surah: string, from: number, to: number) =>
    from === to
      ? t("readRangeOne", { surah, from })
      : t("readRange", { surah, from, to }),
  sessionStep: (i: number, n: number, label: string) =>
    t("sessionStep", { i, n, label }),
  get stepLabel() {
    return {
      read: t("stepLabel.read"),
      review: t("stepLabel.review"),
      root: t("stepLabel.root"),
      reflect: t("stepLabel.reflect"),
    };
  },
  readCount: (done: number, total: number) => t("readCount", { done, total }),
  nextStep: (label: string) => t("nextStep", { label }),
  continueSession: (i: number, n: number) => t("continueSession", { i, n }),
  summaryRead: (n: number) => t("summaryRead", { n }),
  summaryStep: (label: string, state: "done" | "skipped") =>
    t("summaryStep", { label, state }),
  rootMeaning: (meaning: string[]) =>
    t("rootMeaning", { meaning: meaning.join(t("rootMeaningSeparator")) }),
  thisWord: (form: string) => t("thisWord", { form }),
  thisWordMeans: (form: string, meanings: string[]) =>
    t("thisWordMeans", {
      form,
      meanings: meanings.join(t("rootMeaningSeparator")),
    }),
  appearsTimes: (n: number, forms: number) => t("appearsTimes", { n, forms }),
  rootCounts: (n: number, forms: number) => t("rootCounts", { n, forms }),
  countTimes: (n: number) => t("countTimes", { n }),
  rootWordsInAyat: (words: number, ayat: number) =>
    t("rootWordsInAyat", { words, ayat }),
  rootAcrossSpoken: (surahs: number) => t("rootAcrossSpoken", { surahs }),
  rootTheWords: (n: number) => t("rootTheWords", { n }),
  learnIntro: (stages: number, lessons: number) =>
    t("learnIntro", { stages, lessons }),
  learnGrammarTileSub: (n: number) => t("learnGrammarTileSub", { n }),
  grammarHomeSub: (n: number) => t("grammarHomeSub", { n }),
  lessonTeachStep: (n: number, total: number) =>
    t("lessonTeachStep", { n, total }),
  lessonPracticeStep: (n: number, total: number) =>
    t("lessonPracticeStep", { n, total }),
  lessonReadBody: (ref: string) => t("lessonReadBody", { ref }),
  lessonRootOccurs: (n: number) => t("lessonRootOccurs", { n }),
  lessonListen: (ref: string) => t("lessonListen", { ref }),
  lessonProgressLabel: (n: number, total: number) =>
    t("lessonProgressLabel", { n, total }),
  lessonCompletePlace: (n: number, total: number, stage: string) =>
    t("lessonCompletePlace", { n, total, stage }),
  lessonAyatOpen: (n: number) => t("lessonAyatOpen", { n }),
  lessonItemsAdded: (n: number) => t("lessonItemsAdded", { n }),
  lessonOccurrences: (n: number) => t("lessonOccurrences", { n }),
  readSurah: (ref: string) => t("readSurah", { ref }),
  quizRightAnswer: (answer: string) => t("quizRightAnswer", { answer }),
  wordPathNewLeft: (n: number) => t("wordPathNewLeft", { n }),
  wordPathStage: (n: number) => t("wordPathStage", { n }),
  wordPathRank: (n: number) => t("wordPathRank", { n }),
  wordPathSurahs: (n: number) => t("wordPathSurahs", { n }),
  wordPathRelated: (root: string) => t("wordPathRelated", { root }),
  wordPathListTitle: (stage: number, total: number) =>
    t("wordPathListTitle", { stage, total }),
  wordPathReviewCount: (n: number) => t("wordPathReviewCount", { n }),
  stageNumber: (n: number) => t("stageNumber", { n }),
  stageProgress: (done: number, total: number) =>
    t("stageProgress", { done, total }),
  stageProgressBar: (done: number, total: number) =>
    t("stageProgressBar", { done, total }),
  lessonMinutes: (n: number) => t("lessonMinutes", { n }),
  reviewPosition: (n: number, total: number) =>
    t("reviewPosition", { n, total }),
  reviewAyahTitle: (surah: string, n: number) =>
    t("reviewAyahTitle", { surah, n }),
  reviewScore: (good: number, total: number) =>
    t("reviewScore", { good, total }),
  playAyah: (ref: string) => t("playAyah", { ref }),
  playAyahRef: (ref: string) => t("playAyahRef", { ref }),
  pauseAyahRef: (ref: string) => t("pauseAyahRef", { ref }),
  decreaseItem: (name: string) => t("decreaseItem", { name }),
  increaseItem: (name: string) => t("increaseItem", { name }),
  lemmaOccurrences: (n: number) => t("lemmaOccurrences", { n }),
  wordLocation: (word: number | string, ayah: string) => t("wordLocation", { word, ayah }),
  signInResendIn: (seconds: number) => t("signInResendIn", { seconds }),
  signInCodeSent: (email: string) => t("signInCodeSent", { email }),
  signInCodeResentUnverified: (email: string) => t("signInCodeResentUnverified", { email }),
  signInCodeResent: (email: string) => t("signInCodeResent", { email }),
  prayerLocationFallback: (city: string) => t("prayerLocationFallback", { city }),
  ayahCell: (n: number, status: string) => t("ayahCell", { n, status }),
  ayahCellHint: (status: string) => t("ayahCellHint", { status }),
  targetSurahChoice: (label: string, value: string) =>
    t("targetSurahChoice", { label, value }),
  targetJuz: (n: number) => t("targetJuz", { n }),
  targetSurah: (name: string) => t("targetSurah", { name }),
  targetSurahs: (from: string, to: string) => t("targetSurahs", { from, to }),
  targetBehind: (n: number) => t("targetBehind", { n }),
  targetProgress: (label: string) => t("targetProgress", { label }),
  tileAyat: (label: string, n: number) => t("tileAyat", { label, n }),
  skyStar: (name: string, memorized: number, total: number) =>
    t("skyStar", { name, memorized, total }),
  startReviewDue: (n: number) => t("startReviewDue", { n }),
  reciteProgress: (said: number, total: number) =>
    t("reciteProgress", { said, total }),
  reciteHelped: (n: number) => t("reciteHelped", { n }),
  reciteSlips: (n: number) => t("reciteSlips", { n }),
  reciteRetryWord: (n: number) => t("reciteRetryWord", { n }),
  reciteCorrectWord: (n: number) => t("reciteCorrectWord", { n }),
  recitePanelBody: (n: number) => t("recitePanelBody", { n }),
  recitePanelPlace: (surah: string, from: number, to: number, page: number) =>
    t("recitePanelPlace", { surah, from, to, page }),
  reciteListeningAyah: (n: number) => t("reciteListeningAyah", { n }),
  reciteJoining: (from: number, to: number) => t("reciteJoining", { from, to }),
  reciteDoneCounts: (pauses: number, slips: number, peeks: number, said: number) =>
    t("reciteDoneCounts", { pauses, slips, peeks, said }),
  reciteMarkPause: (word: string) => t("reciteMarkPause", { word }),
  reciteMarkSlip: (word: string) => t("reciteMarkSlip", { word }),
  reciteMarkPeek: (word: string) => t("reciteMarkPeek", { word }),
  reciteMarkSaidForYou: (word: string) => t("reciteMarkSaidForYou", { word }),
  recitePageLabel: (page: number, text: string) => t("recitePageLabel", { page, text }),
  recitePanelBodyChosen: (n: number) => t("recitePanelBodyChosen", { n }),
  reciteSurahNoMatch: (query: string) => t("reciteSurahNoMatch", { query }),
  reciteSurahKnown: (known: number, total: number) => t("reciteSurahKnown", { known, total }),
  reciteSurahAyat: (n: number) => t("reciteSurahAyat", { n }),
  reciteDockProgress: (done: number, total: number) => t("reciteDockProgress", { done, total }),
  reciteAmountPages: (n: number) => t("reciteAmountPages", { n }),
  recitePanelPlacePages: (surah: string, from: number, to: number, first: number, last: number) =>
    t("recitePanelPlacePages", { surah, from, to, first, last }),
  reciteEndsAt: (n: number) => t("reciteEndsAt", { n }),
  reciteAllDone: (n: number) => t("reciteAllDone", { n }),
  reciteHiddenWord: (n: number) => t("reciteHiddenWord", { n }),
  reciteCurrentWord: (n: number) => t("reciteCurrentWord", { n }),
  hifzTestHiddenWord: (n: number) => t("hifzTestHiddenWord", { n }),
  hifzTestMissedWord: (word: string) => t("hifzTestMissedWord", { word }),
  hifzTestRange: (surah: string, from: number, to: number) =>
    t("hifzTestRange", { surah, from, to }),
  hifzTestSeconds: (n: number) => t("hifzTestSeconds", { n }),
  hifzQuizProgress: (n: number, total: number) =>
    t("hifzQuizProgress", { n, total }),
  methodCount: (n: number, total: number) => t("methodCount", { n, total }),
  methodStepOf: (n: number, total: number) => t("methodStepOf", { n, total }),
  planPortion: (surah: string, from: number, to: number) =>
    t("planPortion", { surah, from, to }),
  planNextOn: (date: string) => t("planNextOn", { date }),
  planPortionsLeft: (n: number) => t("planPortionsLeft", { n }),
  weekdayShort: (day: number) => t("weekdayShort", { day }),
  orbitsSkyLabel: (count: number) => t("orbitsSkyLabel", { count }),
  orbitsTip: (memorized: number, total: number, state: string) =>
    t("orbitsTip", { memorized, total, state }),
  orbitsNextLesson: (lesson: string) => t("orbitsNextLesson", { lesson }),
  orbitsSurah: (n: number) => t("orbitsSurah", { n }),
  orbitsReviseDue: (n: number) => t("orbitsReviseDue", { n }),
  planDoneBy: (date: string) => t("planDoneBy", { date }),
  planNewAyat: (n: number) => t("planNewAyat", { n }),
  planAboutMinutes: (n: number) => t("planAboutMinutes", { n }),
  planLearningDays: (n: number) => t("planLearningDays", { n }),
  hifzTestFading: (surah: string) => t("hifzTestFading", { surah }),
  hifzTestLastRevised: (n: number) => t("hifzTestLastRevised", { n }),
  guestTryLesson: (title: string) => t("guestTryLesson", { title }),
  seeRootWords: (n: number) => t("seeRootWords", { n }),
  rootInSurah: (n: number, lit: boolean) => t(lit ? "rootInSurahLit" : "rootInSurah", { n }),
  ayahLabel: (n: number) => t("ayahLabel", { n }),
  wordMoreLabel: (word: string) => t("wordMoreLabel", { word }),
  knownSummary: (n: number, total: number) => t("knownSummary", { n, total }),
  creditTranslation: (name: string) => t("creditTranslation", { name }),
  seeAllOccurrences: (n: number) => t("seeAllOccurrences", { n }),
  seeAllOccurrencesLabel: (n: number) => t("seeAllOccurrencesLabel", { n }),
  wordStudySurahHeader: (n: number, name: string, count: number) =>
    t("wordStudySurahHeader", { n, name, count }),
  ayahRef: (surah: string, n: number) => t("ayahRef", { surah, n }),
  ayahRangeRef: (surah: string, from: number, to: number) =>
    t("ayahRangeRef", { surah, from, to }),
  ayahOfDayMinutes: (minutes: number) => t("ayahOfDayMinutes", { minutes }),
  surahNumber: (n: number) => t("surahNumber", { n }),
  hifzSurahProgress: (
    surah: string,
    memorized: number,
    learning: number,
    total: number,
  ) => t("hifzSurahProgress", { surah, memorized, learning, total }),
  hifzSurahProgressNoTotal: (memorized: number, learning: number) =>
    t("hifzSurahProgressNoTotal", { memorized, learning }),
  profileJuzName: (n: number) => t("profileJuzName", { n }),
  createProfileStep: (n: number, total: number) =>
    t("createProfileStep", { n, total }),
  createProfilePreview: (level: string, goal: string) =>
    `${t(`level.${level}` as MessageKey)} · ${t(`goal.${goal}` as MessageKey)}`,
  profileHafizOf: (juz: string) => t("profileHafizOf", { juz }),
  profileJuzHeld: (n: number) => t("profileJuzHeld", { n }),
  profileSince: (date: string) => t("profileSince", { date }),
  profileShelfSpine: (n: number, have: number, total: number) =>
    t("profileShelfSpine", { n, have, total }),
  profileShelfCaption: (n: number, have: number, total: number) =>
    t("profileShelfCaption", { n, have, total }),
  profileShelfToGo: (n: number) => t("profileShelfToGo", { n }),
  profileShelfSurah: (name: string, have: number, total: number) =>
    t("profileShelfSurah", { name, have, total }),
  journeyCardSub: (n: number) => t("journeyCardSub", { n }),
  journeyOfTotal: (total: number) => t("journeyOfTotal", { total }),
  journeyHeroSpoken: (n: number, total: number) =>
    t("journeyHeroSpoken", { n, total }),
  journeyFactSurahs: (n: number) => t("journeyFactSurahs", { n }),
  journeyFactJuz: (n: number) => t("journeyFactJuz", { n }),
  journeyFactLearning: (n: number) => t("journeyFactLearning", { n }),
  memorizeReciterChip: (name: string) => t("memorizeReciterChip", { name }),
  profileMilestonesNote: (n: number, total: number) =>
    t("profileMilestonesNote", { n, total }),
  profileMilestoneName: (key: string, n: number) =>
    t("profileMilestoneName", { key, n }),
  profileMilestoneHave: (have: number, need: number) =>
    t("profileMilestoneHave", { have, need }),
  profileMilestoneToGo: (n: number) => t("profileMilestoneToGo", { n }),
  profileMilestoneSpoken: (name: string, state: string) =>
    t("profileMilestoneSpoken", { name, state }),
  profileMonthDays: (n: number) => t("profileMonthDays", { n }),
  profileDaySpoken: (day: string, level: string) =>
    t("profileDaySpoken", { day, level }),
  profileSurahCount: (n: number) => t("profileSurahCount", { n }),
  profileBandSpoken: (band: string, count: string) =>
    t("profileBandSpoken", { band, count }),
  profileMore: (n: number) => t("profileMore", { n }),
  profileTabLearning: (n: number) => t("profileTabLearning", { n }),
  profileTabMemorized: (n: number) => t("profileTabMemorized", { n }),
  profileTabFading: (n: number) => t("profileTabFading", { n }),
  profileSurahRow: (n: number, name: string) =>
    t("profileSurahRow", { n, name }),
  profileShowAll: (n: number) => t("profileShowAll", { n }),
  hifzStatus: (stage: string) => t("hifzStatus", { stage }),
  hifzStageChip: (stage: string) => t("hifzStageChip", { stage }),
  hifzStageSpoken: (stage: string) => t("hifzStageSpoken", { stage }),
  hifzRepetitions: (done: number, target: number) =>
    t("hifzRepetitions", { done, target }),
  hifzRepTarget: (n: number) => t("hifzRepTarget", { n }),
  hifzLoop: (n: number) => t("hifzLoop", { n }),
  hifzLoopSpoken: (n: number) => t("hifzLoopSpoken", { n }),
  hifzReviews: (n: number, when: string) => t("hifzReviews", { n, when }),
  hifzDueInDays: (n: number) => t("hifzDueInDays", { n }),
  hifzLast: (rating: string) => t("hifzLast", { rating }),
  hifzRating: (rating: string) => t("hifzRating", { rating }),
  hifzRateSpoken: (rating: string) => t("hifzRateSpoken", { rating }),
  weekDrops: (done: number, days: number, open: boolean) =>
    t("weekDrops", { done, days, open: String(open) }),
  /** "about 7 months": numbers from `pace()`, words from the catalog. */
  portionSpan: (n: number, period: "days" | "months" | "years") =>
    t("portionSpan", { n, period }),
  portionPace: (way: "read" | "memorize", n: number, period: "days" | "months" | "years") =>
    t(way === "read" ? "portionPaceRead" : "portionPaceMemorize", {
      span: t("portionSpan", { n, period }),
    }),
  portionSummaryRead: (read: string) => t("portionSummaryRead", { read }),
  portionSummaryMemorize: (memorize: string) =>
    t("portionSummaryMemorize", { memorize }),
  portionSummaryEither: (read: string, memorize: string) =>
    t("portionSummaryEither", { read, memorize }),
  portionHeroEither: (read: string, memorize: string) =>
    t("portionHeroEither", { read, memorize }),
  portionReadProgress: (done: number, total: number) =>
    t("portionReadProgress", { done, total }),
  memorizeTodayRowDetail: (done: number, total: number) =>
    t("memorizeTodayRowDetail", { done, total }),
  portionMemorizedToday: (n: number, unit: "ayahs" | "pages" = "ayahs") =>
    t("portionMemorizedToday", { n, unit }),
  continueFrom: (surah: string, ayah: number | null) =>
    ayah ? t("continueFrom", { surah, ayah }) : surah,
  review: (n: number) => t("review", { n }),
  portionReadFor: (amount: string) => t("portionReadFor", { amount }),
  portionSummary: (amount: string, min: number) =>
    t("portionSummary", { amount, min }),
  portionRangeAcross: (
    surahFrom: string,
    from: number,
    surahTo: string,
    to: number,
  ) => t("portionRangeAcross", { surahFrom, from, surahTo, to }),
  get riverTitle() {
    return Object.freeze({
      afterFajr: t("riverTitle.afterFajr"),
      midday: t("riverTitle.midday"),
      maghrib: t("riverTitle.maghrib"),
      night: t("riverTitle.night"),
    });
  },
  familyWeek: (n: number) => t("familyWeek", { n }),
  daysFlowingLabel: (n: number) => t("daysFlowingLabel", { n }),
  byHeartLabel: (n: number) => t("byHeartLabel", { n }),
  ofTargetLabel: (target: string) => t("ofTargetLabel", { target }),
  removeWarning: (name: string) => t("removeWarning", { name }),
  historyDrops: (done: number, days: number, open: boolean) =>
    t("historyDrops", { done, days, open: String(open) }),
  emptySearchTitle: (query: string) => t("emptySearchTitle", { query }),
  wordsHeroDue: (n: number) => t("wordsHeroDue", { n }),
  wordsHeroRoot: (letters: string) => t("wordsHeroRoot", { letters }),
  wordsReviewN: (n: number) => t("wordsReviewN", { n }),
  reciterNoMatch: (query: string) => t("reciterNoMatch", { query }),
  readJuzN: (n: number) => t("readJuzN", { n }),
  readJuzProgress: (done: number, total: number) =>
    t("readJuzProgress", { done, total }),
  readJuzStart: (n: number) => t("readJuzStart", { n }),
  readJuzNoStart: (n: number, surah: string) => t("readJuzNoStart", { n, surah }),
  readJuzStartsAt: (n: number, surah: string, key: string) =>
    t("readJuzStartsAt", { n, surah, key }),
  readJuzToggle: (n: number, open: boolean) =>
    t("readJuzToggle", { n, open: String(open) }),
  readPageN: (n: number) => t("readPageN", { n }),
  readOpenSurah: (name: string) => t("readOpenSurah", { name }),
  readSurahRow: (n: number, name: string, detail: string, page: number) =>
    t("readSurahRow", { n, name, detail, page }),
  verseAt: (n: number) => t("verseAt", { n }),
  continueFromVerse: (n: number) => t("continueFromVerse", { n }),
  versesPlace: (n: number, place: string) => t("versesPlace", { n, place }),
  studyStripFacts: (n: number, ayat: number, place: string) =>
    t("studyStripFacts", { n, total: 114, ayat, place }),
  surahEndOf: (surah: string) => t("surahEndOf", { surah }),
  surahPreviousNamed: (surah: string) => t("surahPreviousNamed", { surah }),
  surahNextNamed: (surah: string) => t("surahNextNamed", { surah }),
  surahNextShort: (surah: string) => t("surahNextShort", { surah }),
  completedVerses: (n: number) => t("completedVerses", { n }),
  ofAyat: (read: number, total: number) => t("ofAyat", { read, total }),
  settingsAppVersionValue: (version: string) =>
    t("settingsAppVersionValue", { version }),
  prayerLocationDenied: (city: string) => t("prayerLocationDenied", { city }),
  prayerLocationUnavailable: (city: string) =>
    t("prayerLocationUnavailable", { city }),
  prayerCityHint: (country: string) => t("prayerCityHint", { country }),
  prayerReminderAccessibilityLabel: (prayer: string) =>
    t("prayerReminderAccessibilityLabel", { prayer }),
  prayerColourReset: (slot: string) => t("prayerColourReset", { slot }),
  prayerColourSlider: (slot: string, adjustment: string) =>
    t("prayerColourSlider", { slot, adjustment }),
  prayerReminderMinutes: (minutes: number) =>
    t("prayerReminderMinutes", { minutes }),
  reminderAfterPrayer: (minutes: number, prayer: string) =>
    t("reminderAfterPrayer", { minutes, prayer }),
  reminderReviewBody: (n: number) => t("reminderReviewBody", { n }),
  tafsirPickAyah: (surah: string) => t("tafsirPickAyah", { surah }),
  tafsirAyah: (key: string) => t("tafsirAyah", { key }),
  tafsirAyahs: (range: string) => t("tafsirAyahs", { range }),
  tafsirAboutBook: (book: string) => t("tafsirAboutBook", { book }),
  tafsirTextSize: (percent: number) => t("tafsirTextSize", { percent }),
  tafsirMinutesRead: (minutes: number) => t("tafsirMinutesRead", { minutes }),
  tafsirExplainedWith: (key: string) => t("tafsirExplainedWith", { key }),
  readerPortionProgress: (done: number, total: number) =>
    t("readerPortionProgress", { done, total }),
  translationCardLabel: (verseKey: string) =>
    t("translationCardLabel", { verseKey }),
  freeroamPace: (minutes: number) => t("freeroamPace", { minutes }),
  tipStep: (step: number, total: number) => t("tipStep", { step, total }),
  tajweedInSurah: (count: number) => t("tajweedInSurah", { count }),
  tajweedMore: (count: number) => t("tajweedMore", { count }),
  freeroamRemaining: (fraction: string, time: string) =>
    t("freeroamRemaining", { fraction, time }),
  get readerGlowColours() {
    return {
      accent: t("readerGlowColours.accent"),
      gold: t("readerGlowColours.gold"),
      emerald: t("readerGlowColours.emerald"),
      sky: t("readerGlowColours.sky"),
      rose: t("readerGlowColours.rose"),
      violet: t("readerGlowColours.violet"),
    };
  },
  get tafsirBookAuthor() {
    return {
      en_simple: t("tafsirBookAuthor.en_simple"),
      en_moderate: t("tafsirBookAuthor.en_moderate"),
      en_detailed: t("tafsirBookAuthor.en_detailed"),
      ar_simple: t("tafsirBookAuthor.ar_simple"),
      ar_moderate: t("tafsirBookAuthor.ar_moderate"),
      ar_detailed: t("tafsirBookAuthor.ar_detailed"),
    };
  },
  get tafsirBookLanguage() {
    return {
      en_simple: t("tafsirBookLanguage.en_simple"),
      en_moderate: t("tafsirBookLanguage.en_moderate"),
      en_detailed: t("tafsirBookLanguage.en_detailed"),
      ar_simple: t("tafsirBookLanguage.ar_simple"),
      ar_moderate: t("tafsirBookLanguage.ar_moderate"),
      ar_detailed: t("tafsirBookLanguage.ar_detailed"),
    };
  },
  get tafsirBookAbout() {
    return {
      en_simple: t("tafsirBookAbout.en_simple"),
      en_moderate: t("tafsirBookAbout.en_moderate"),
      en_detailed: t("tafsirBookAbout.en_detailed"),
      ar_simple: t("tafsirBookAbout.ar_simple"),
      ar_moderate: t("tafsirBookAbout.ar_moderate"),
      ar_detailed: t("tafsirBookAbout.ar_detailed"),
    };
  },
  get markerNames() {
    return {
      gold: t("markerNames.gold"),
      emerald: t("markerNames.emerald"),
      rose: t("markerNames.rose"),
      sky: t("markerNames.sky"),
      violet: t("markerNames.violet"),
    };
  },
  get tajweedRuleNames() {
    return {
      ham_wasl: t("tajweedRuleNames.ham_wasl"),
      slnt: t("tajweedRuleNames.slnt"),
      laam_shamsiyah: t("tajweedRuleNames.laam_shamsiyah"),
      madda_normal: t("tajweedRuleNames.madda_normal"),
      madda_permissible: t("tajweedRuleNames.madda_permissible"),
      madda_necessary: t("tajweedRuleNames.madda_necessary"),
      madda_obligatory: t("tajweedRuleNames.madda_obligatory"),
      qalaqah: t("tajweedRuleNames.qalaqah"),
      ikhafa: t("tajweedRuleNames.ikhafa"),
      ikhafa_shafawi: t("tajweedRuleNames.ikhafa_shafawi"),
      iqlab: t("tajweedRuleNames.iqlab"),
      idgham_ghunnah: t("tajweedRuleNames.idgham_ghunnah"),
      idgham_wo_ghunnah: t("tajweedRuleNames.idgham_wo_ghunnah"),
      idgham_mutajanisayn: t("tajweedRuleNames.idgham_mutajanisayn"),
      idgham_mutaqaribayn: t("tajweedRuleNames.idgham_mutaqaribayn"),
      idgham_shafawi: t("tajweedRuleNames.idgham_shafawi"),
      ghunnah: t("tajweedRuleNames.ghunnah"),
    };
  },
  get tajweedRuleDescriptions() {
    return {
      ham_wasl: t("tajweedRuleDescriptions.ham_wasl"),
      slnt: t("tajweedRuleDescriptions.slnt"),
      laam_shamsiyah: t("tajweedRuleDescriptions.laam_shamsiyah"),
      madda_normal: t("tajweedRuleDescriptions.madda_normal"),
      madda_permissible: t("tajweedRuleDescriptions.madda_permissible"),
      madda_necessary: t("tajweedRuleDescriptions.madda_necessary"),
      madda_obligatory: t("tajweedRuleDescriptions.madda_obligatory"),
      qalaqah: t("tajweedRuleDescriptions.qalaqah"),
      ikhafa: t("tajweedRuleDescriptions.ikhafa"),
      ikhafa_shafawi: t("tajweedRuleDescriptions.ikhafa_shafawi"),
      iqlab: t("tajweedRuleDescriptions.iqlab"),
      idgham_ghunnah: t("tajweedRuleDescriptions.idgham_ghunnah"),
      idgham_wo_ghunnah: t("tajweedRuleDescriptions.idgham_wo_ghunnah"),
      idgham_mutajanisayn: t("tajweedRuleDescriptions.idgham_mutajanisayn"),
      idgham_mutaqaribayn: t("tajweedRuleDescriptions.idgham_mutaqaribayn"),
      idgham_shafawi: t("tajweedRuleDescriptions.idgham_shafawi"),
      ghunnah: t("tajweedRuleDescriptions.ghunnah"),
    };
  },
  get tajweedRuleExamples() {
    return {
      ham_wasl: t("tajweedRuleExamples.ham_wasl"),
      slnt: t("tajweedRuleExamples.slnt"),
      laam_shamsiyah: t("tajweedRuleExamples.laam_shamsiyah"),
      madda_normal: t("tajweedRuleExamples.madda_normal"),
      madda_permissible: t("tajweedRuleExamples.madda_permissible"),
      madda_necessary: t("tajweedRuleExamples.madda_necessary"),
      madda_obligatory: t("tajweedRuleExamples.madda_obligatory"),
      qalaqah: t("tajweedRuleExamples.qalaqah"),
      ikhafa: t("tajweedRuleExamples.ikhafa"),
      ikhafa_shafawi: t("tajweedRuleExamples.ikhafa_shafawi"),
      iqlab: t("tajweedRuleExamples.iqlab"),
      idgham_ghunnah: t("tajweedRuleExamples.idgham_ghunnah"),
      idgham_wo_ghunnah: t("tajweedRuleExamples.idgham_wo_ghunnah"),
      idgham_mutajanisayn: t("tajweedRuleExamples.idgham_mutajanisayn"),
      idgham_mutaqaribayn: t("tajweedRuleExamples.idgham_mutaqaribayn"),
      idgham_shafawi: t("tajweedRuleExamples.idgham_shafawi"),
      ghunnah: t("tajweedRuleExamples.ghunnah"),
    };
  },
  chipLabel: (name: string) => t("chipLabel", { name }),
  listenSubtitle: (surah: string) => t("listenSubtitle", { surah }),
  currentlyOn: (surah: string, verse?: number, page?: number) =>
    !verse
      ? t("currentlyOn", { surah })
      : page
        ? t("currentlyOnVersePage", { surah, verse, page })
        : t("currentlyOnVerse", { surah, verse }),
  times: (n: number) => t("times", { n }),
  listenRepeatValue: (n: number) => t("listenRepeatValue", { n }),
  listenSpeedValue: (rate: string) => t("listenSpeedValue", { rate }),
  listenSleepLeft: (n: number) => t("listenSleepLeft", { n }),
  repeatOf: (rep: number, total: number) => t("repeatOf", { rep, total }),
  repeatRingLabel: (ayah: number, rep: number, total: number) =>
    t("repeatRingLabel", { ayah, rep, total }),
  vocabStatsLine: (mastered: number, learning: number, remaining: number) =>
    t("vocabStatsLine", { mastered, learning, remaining }),
  wordsCount: (n: number) => t("wordsCount", { n }),
  wordsCoverageLine: (known: number, total: number, share: number) =>
    t("wordsCoverageLine", { known, total, percent: Math.round(share * 100) }),
  wordsCoverageBarLabel: (mastered: number, learning: number, fresh: number) =>
    t("wordsCoverageBarLabel", {
      mastered: Math.round(mastered * 100),
      learning: Math.round(learning * 100),
      fresh: Math.round(fresh * 100),
    }),
  wordOccurrences: (n: number) => t("wordOccurrences", { n }),
  wordOccurrencesLabel: (n: number) => t("wordOccurrencesLabel", { n }),
  topWordsInsight: (share: number) =>
    t("topWordsInsight", { percent: Math.round(share * 100) }),
  wordState: (state: string) => state,
  dueCount: (n: number) => t("dueCount", { n }),
  nextUpReview: (n: number) =>
    t("nextUpReview", { n, count: n > 999 ? "999+" : n }),
  quizScoreLine: (correct: number, total: number) =>
    t("quizScoreLine", { correct, total }),
  quizMasteredLine: (n: number) => t("quizMasteredLine", { n }),
  versesRange: (from: number, to: number) =>
    from === to
      ? t("versesRangeOne", { from })
      : t("versesRange", { from, to }),
  lengthOption: (n: number) => t("lengthOption", { n }),
  grammarMastered: (n: number, total: number) =>
    t("grammarMastered", { n, total }),
  grammarProgress: (i: number, n: number) => t("grammarProgress", { i, n }),
  teacherScore: (correct: number, total: number) => t("teacherScore", { correct, total }),
  teacherSlips: (count: number) => t("teacherSlips", { count }),
  teacherWordOf: (n: number, total: number, gloss: string) => t("teacherWordOf", { n, total, gloss }),
  lookTitleOf: (n: number, total: number) => t("lookTitleOf", { n, total }),
  pictureCount: (label: string, count: number) => t("pictureCount", { label, count }),
  pictureAway: (label: string) => t("pictureAway", { label }),
  noticeLook: (place: string) => t("noticeLook", { place }),
  teacherStep: (n: number, total: number) => t("teacherStep", { n, total }),
  teacherResume: (n: number) => t("teacherResume", { n }),
  grammarRouteFound: (n: number, total: number) => t("grammarRouteFound", { n, total }),
  grammarRouteLesson: (lesson: string) => t("grammarRouteLesson", { lesson }),
  ladderLevel: (level: number) => t("ladderLevel", { level }),
  ladderLevelAbout: (level: number) => t("ladderLevelAbout", { level }),
  ladderLevelTally: (n: number, total: number) => t("ladderLevelTally", { n, total }),
  ladderSteady: (n: number) => t("ladderSteady", { n }),
  ladderShowLevel: (level: string) => t("ladderShowLevel", { level }),
  ladderHideLevel: (level: string) => t("ladderHideLevel", { level }),
  steadyDoneBody: (n: number) => t("steadyDoneBody", { n }),
  steadyAgain: (n: number) => t("steadyAgain", { n }),
  steadyFrom: (step: string) => t("steadyFrom", { step }),
  placeBelow: (n: number) => t("placeBelow", { n }),
  placeTopBody: (n: number) => t("placeTopBody", { n }),
  routePracticeOf: (n: number, total: number) => t("routePracticeOf", { n, total }),
  chapterPageOf: (n: number, total: number) => t("chapterPageOf", { n, total }),
  chapterPageGo: (n: number, kind: string) => t("chapterPageGo", { n, kind }),
  chapterWordsTurned: (n: number, total: number) => t("chapterWordsTurned", { n, total }),
  chapterExampleOf: (n: number, total: number) => t("chapterExampleOf", { n, total }),
  listenOf: (n: number, total: number) => t("listenOf", { n, total }),
  finishUntried: (n: number) => t("finishUntried", { n }),
  finishNext: (point: string) => t("finishNext", { point }),
  finishDoneNext: (point: string) => t("finishDoneNext", { point }),
  correctHint: (meant: string) => t("correctHint", { meant }),
  familyHint: (sense: string) => t("familyHint", { sense }),
  familyAsk: (en: string) => t("familyAsk", { en }),
  familyOther: (en: string) => t("familyOther", { en }),
  rungAyahFind: (find: string) => t("rungAyahFind", { find }),
  rungAyahKey: (key: string) => t("rungAyahKey", { key }),
  rungAyahWord: (gloss: string) => t("rungAyahWord", { gloss }),
  fatihahAyahOf: (n: number) => t("fatihahAyahOf", { n }),
  fatihahAyahLabel: (n: number, state: string) => t("fatihahAyahLabel", { n, state }),
  fatihahKnots: (done: number) => t("fatihahKnots", { done }),
  fatihahAyahSet: (n: number) => t("fatihahAyahSet", { n }),
  fatihahNextLesson: (n: number) => t("fatihahNextLesson", { n }),
  prayerAyahOf: (n: number, total: number) => t("prayerAyahOf", { n, total }),
  prayerKnots: (done: number, total: number) => t("prayerKnots", { done, total }),
  prayerAyahSet: (n: number) => t("prayerAyahSet", { n }),
  prayerNextLesson: (surah: string, n: number) => t("prayerNextLesson", { surah, n }),
  grammarScore: (c: number, n: number) => t("grammarScore", { c, n }),
  grammarNewlyMastered: (topic: string, n: number) =>
    t("grammarNewlyMastered", { topic, n }),
  grammarTopicMastered: (topic: string) => t("grammarTopicMastered", { topic }),
  grammarWordChip: (i: number, n: number, word: string) =>
    t("grammarWordChip", { i, n, word }),
  grammarWordChipUsed: (i: number, n: number, word: string) =>
    t("grammarWordChipUsed", { i, n, word }),
  grammarOptionChip: (i: number, n: number, text: string) =>
    t("grammarOptionChip", { i, n, text }),
  grammarUnsaved: (n: number) => t("grammarUnsaved", { n }),
  get quranLockDisclosure() {
    return list("quranLockDisclosure", 5);
  },
  get quranLockParentDisclosure() {
    return list("quranLockParentDisclosure", 5);
  },
  get quranLockParentSetupOnPhoneSteps() {
    return list("quranLockParentSetupOnPhoneSteps", 4);
  },
  get quranChildDisclosure() {
    return list("quranChildDisclosure", 5);
  },
  get quranLockTamper() {
    return {
      usage_access_revoked: t("quranLockTamper.usage_access_revoked"),
      overlay_revoked: t("quranLockTamper.overlay_revoked"),
      service_stopped: t("quranLockTamper.service_stopped"),
      screen_time_revoked: t("quranLockTamper.screen_time_revoked"),
    };
  },
  /** Ḥiṣn al-Muslim: the Today card, the book and the chapter screens. */
  get adhkar() {
    return {
      bookTitle: t("adhkar.bookTitle"),
      bookTitleAr: t("adhkar.bookTitleAr"),
      morning: t("adhkar.morning"),
      evening: t("adhkar.evening"),
      afterSalah: t("adhkar.afterSalah"),
      sleep: t("adhkar.sleep"),
      progress: (done: number, total: number) =>
        t("adhkar.progress", { done, total }),
      slotDone: (name: string) => t("adhkar.slotDone", { name }),
      stepToday: t("adhkar.stepToday"),
      stepLater: t("adhkar.stepLater"),
      stepTomorrow: t("adhkar.stepTomorrow"),
      stepLabel: (name: string, when: string) => t("adhkar.stepLabel", { name, when }),
      chapters: (n: number) => t("adhkar.chapters", { n }),
      search: t("adhkar.search"),
      favourites: t("adhkar.favourites"),
      items: (n: number) => t("adhkar.items", { n }),
      translitShow: t("adhkar.translitShow"),
      translitHide: t("adhkar.translitHide"),
      meaningShow: t("adhkar.meaningShow"),
      meaningHide: t("adhkar.meaningHide"),
      /** The "Aa" control's name; its value is the current size's name, and a press makes the text the next size. */
      textSize: t("adhkar.textSize"),
      textSizeName: (size: "small" | "medium" | "large") =>
        size === "small"
          ? t("adhkar.textSizeSmall")
          : size === "large"
            ? t("adhkar.textSizeLarge")
            : t("adhkar.textSizeMedium"),
      counterLabel: (left: number) => t("adhkar.counterLabel", { left }),
      counterDone: t("adhkar.counterDone"),
      step: (step: number, steps: number) =>
        t("adhkar.step", { step, steps }),
      next: t("adhkar.next"),
      previous: t("adhkar.previous"),
      /** The counter's progress within a step: "2 / 3". */
      tally: (n: number, target: number) => t("adhkar.tally", { n, target }),
      reset: t("adhkar.reset"),
      notFound: t("adhkar.notFound"),
      toBook: t("adhkar.toBook"),
      /** The portal button: the way to the book's list of chapters. */
      openChapters: t("adhkar.openChapters"),
      /** Over the chapter this moment suggests, and over the one last opened when no time suggests any. */
      forNow: t("adhkar.forNow"),
      lastOpened: t("adhkar.lastOpened"),
      /** A row of the book read aloud once its chapter is done today. */
      rowDone: (label: string) => t("adhkar.rowDone", { label }),
      /** Plays the recording of the dhikr on the page; while it sounds, `audioPause` stops it. */
      listen: t("adhkar.listen"),
      audioPause: t("adhkar.audioPause"),
      /** Reads the chapter aloud from the page shown, turning the pages; `playAllStop` while it does. */
      playAll: t("adhkar.playAll"),
      playAllStop: t("adhkar.playAllStop"),
      audioError: t("adhkar.audioError"),
      /** Said in the dock when a recording would not play; pressing it tries again. */
      audioRetry: t("adhkar.audioRetry"),
      /** The share button's name; it opens a small sheet with "Copy text" and "Share as image". */
      share: t("adhkar.share"),
      shareTitle: t("adhkar.shareTitle"),
      shareCopyText: t("adhkar.shareCopyText"),
      shareAsImage: t("adhkar.shareAsImage"),
      shareCopied: t("adhkar.shareCopied"),
      shareImageFailed: t("adhkar.shareImageFailed"),
      /** Under the picture of a dhikr, and the line that ends its copied text. */
      shareFooter: t("adhkar.shareFooter"),
      shareSignature: t("adhkar.shareSignature"),
      /** The line under a dhikr naming where the book took it from (ADR 0025); long notes fold to a few lines. */
      source: t("adhkar.source"),
      sourceMore: t("adhkar.sourceMore"),
      sourceLess: t("adhkar.sourceLess"),
      /** The counter's long-press: takes one count back. The hint tells a screen-reader user it exists. */
      takeOneBack: t("adhkar.takeOneBack"),
      takeOneBackHint: t("adhkar.takeOneBackHint"),
      /** The bar that follows "Start again": what happened, and the way back. */
      startedAgain: t("adhkar.startedAgain"),
      undo: t("adhkar.undo"),
      /** The compact counter of a dhikr said once. */
      tapWhenSaid: t("adhkar.tapWhenSaid"),
      /** The closing leaf after the last dhikr of a chapter. */
      completeEyebrow: t("adhkar.completeEyebrow"),
      closingMorning: t("adhkar.closingMorning"),
      closingEvening: t("adhkar.closingEvening"),
      closingAfterSalah: t("adhkar.closingAfterSalah"),
      closingSleep: t("adhkar.closingSleep"),
      closingBlessing: t("adhkar.closingBlessing"),
      backToToday: t("adhkar.backToToday"),
      readAgain: t("adhkar.readAgain"),
      /** Morning and evening: the chooser at the top of chapter 27 and the two marks on its row in the book. */
      slotMorning: t("adhkar.slotMorning"),
      slotEvening: t("adhkar.slotEvening"),
      slotAll: t("adhkar.slotAll"),
      slotChooser: t("adhkar.slotChooser"),
      /** A label on an item of chapter 27 that belongs to one half of the day, shown when the chapter is read whole. */
      onlyMorning: t("adhkar.onlyMorning"),
      onlyEvening: t("adhkar.onlyEvening"),
      /** The shared "Loading", for a Quran panel still on its way. */
      loading: t("readLoading"),
      quranLabel: (key: string) => t("adhkar.quranLabel", { key }),
      wholeAyahMeaning: (key: string) =>
        t("adhkar.wholeAyahMeaning", { key }),
      read: (surah: string) => t("adhkar.read", { surah }),
      quranError: t("adhkar.quranError"),
      /** The shared "Try again", so retry reads the same everywhere. */
      retry: t("retry"),
      favouriteAdd: t("adhkar.favouriteAdd"),
      favouriteRemove: t("adhkar.favouriteRemove"),
      ofN: (n: number, total: number) => t("adhkar.ofN", { n, total }),
      noMatches: t("adhkar.noMatches"),
      /** Under a chapter the search found by its Arabic text; the Arabic itself is never shown there. */
      inArabicText: t("adhkar.inArabicText"),
      /** The book's shelves: chapters grouped by the moment of life they belong to. */
      shelf: (key: ShelfKey) => t(`adhkar.shelf.${key}` as MessageKey),
      viewLabel: t("adhkar.viewLabel"),
      viewByMoment: t("adhkar.viewByMoment"),
      viewInOrder: t("adhkar.viewInOrder"),
      /** A shelf's header read aloud: its name, then how many chapters it holds. */
      shelfLabel: (name: string, chapters: string) => t("adhkar.shelfLabel", { name, chapters }),
      /** How many of a shelf's chapters have been read right through today. */
      shelfDone: (n: number) => t("adhkar.shelfDone", { n }),
      /** A row of the book read aloud: its place in the book, its title, how many adhkar. */
      chapterRow: (n: number, title: string, items: string) =>
        t("adhkar.chapterRow", { n, title, items }),
      /** The shared "Back" and "Clear the search", so they read the same as the reader's. */
      back: t("readerBack"),
      clearSearch: t("readTab.clearFind"),
    };
  },
  /** Adhkar of the day: one opt-in Ḥiṣn al-Muslim notification a day, at a prayer-linked moment. */
  get adhkarOfDay() {
    return {
      name: t("adhkarOfDay.name"),
      note: t("adhkarOfDay.note"),
      settingsHint: t("adhkarOfDay.settingsHint"),
      titleSleep: t("adhkarOfDay.titleSleep"),
      titleAfter: (prayer: string) => t("adhkarOfDay.titleAfter", { prayer }),
      appName: t("adhkarOfDay.appName"),
      now: t("adhkarOfDay.now"),
      kindMorning: t("adhkarOfDay.kindMorning"),
      kindEvening: t("adhkarOfDay.kindEvening"),
      kindAfter: t("adhkarOfDay.kindAfter"),
      kindSleep: t("adhkarOfDay.kindSleep"),
      previewLabel: (title: string, body: string) =>
        t("adhkarOfDay.previewLabel", { title, body }),
      askTitle: t("adhkarOfDay.askTitle"),
      askLead: t("adhkarOfDay.askLead"),
      askOn: t("adhkarOfDay.askOn"),
      askNotNow: t("adhkarOfDay.askNotNow"),
      askLater: t("adhkarOfDay.askLater"),
      blocked: t("adhkarOfDay.blocked"),
      rowOn: t("adhkarOfDay.rowOn"),
      rowOff: t("adhkarOfDay.rowOff"),
      askDone: t("adhkarOfDay.askDone"),
      askOnNote: t("adhkarOfDay.askOnNote"),
    };
  },
};

type Shaped = typeof shaped;
type Plain = { readonly [K in Exclude<PlainKey, keyof Shaped>]: string };
const plain: ReadonlySet<string | symbol> = new Set(
  plainKeys.filter((k) => !(k in shaped)),
);

/**
 * User-facing text. The words live in shared/strings/en.json (and its translations). A string that
 * takes no values is served by its key with no entry here: add it to en.json, run the generator,
 * and read `copy.itsKey`. Every read uses the current Interface Language, so read at render time.
 */
export const copy = new Proxy(shaped, {
  get: (target, key, receiver) =>
    plain.has(key) ? t(key as PlainKey) : Reflect.get(target, key, receiver),
  has: (target, key) => plain.has(key) || key in target,
  ownKeys: (target) => [
    ...Reflect.ownKeys(target),
    ...(plain as ReadonlySet<string>),
  ],
  getOwnPropertyDescriptor: (target, key) =>
    plain.has(key)
      ? {
          value: t(key as PlainKey),
          enumerable: true,
          configurable: true,
          writable: false,
        }
      : Reflect.getOwnPropertyDescriptor(target, key),
  set: () => false,
  defineProperty: () => false,
  deleteProperty: () => false,
}) as Readonly<Shaped> & Plain;
