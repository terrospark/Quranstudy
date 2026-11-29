import { t } from "./i18n/store";
import type { MessageKey } from "./i18n/generated/catalog";

type Unit = "ayahs" | "pages" | "minutes";

/** A JSON array in shared/strings, flattened by the generator to "key.0", "key.1", … */
const list = (key: string, n: number) =>
  Array.from({ length: n }, (_, i) => t(`${key}.${i}` as MessageKey));

/**
 * User-facing text. The words live in shared/strings/en.json (and its translations); each entry
 * here reads the current Interface Language when accessed, so read `copy.x` at render time.
 */
export const copy = Object.freeze({
  get search() {
    return t("search");
  },
  get qiblaLink() {
    return t("qiblaLink");
  },
  get portionSubtitle() {
    return t("portionSubtitle");
  },
  get portionUnit() {
    return t("portionUnit");
  },
  get firstDay() {
    return t("firstDay");
  },
  daysCount: (n: number) => t("daysCount", { n }),
  firstLessonCard: (min: number) => t("firstLessonCard", { min }),
  nextLessonCard: (min: number) => t("nextLessonCard", { min }),
  get reviewStrengthen() {
    return t("reviewStrengthen");
  },
  get explore() {
    return t("explore");
  },
  get tabToday() {
    return t("tabToday");
  },
  get tabRead() {
    return t("tabRead");
  },
  get tabLearn() {
    return t("tabLearn");
  },
  get tabMemorize() {
    return t("tabMemorize");
  },
  get searchPlaceholder() {
    return t("searchPlaceholder");
  },
  get journey() {
    return t("journey");
  },
  get journeyTagline() {
    return t("journeyTagline");
  },
  get journeyConsistency() {
    return t("journeyConsistency");
  },
  get journeyGoalCompletion() {
    return t("journeyGoalCompletion");
  },
  get journeyReading() {
    return t("journeyReading");
  },
  get journeyVocabulary() {
    return t("journeyVocabulary");
  },
  get journeyWordsLearned() {
    return t("journeyWordsLearned");
  },
  get journeyDue() {
    return t("journeyDue");
  },
  get journeyContinue() {
    return t("journeyContinue");
  },
  get journeyOpenMushaf() {
    return t("journeyOpenMushaf");
  },
  get journeyStartRevision() {
    return t("journeyStartRevision");
  },
  get journeyNotAssessed() {
    return t("journeyNotAssessed");
  },
  get journeyAnalytics() {
    return t("journeyAnalytics");
  },
  get journeyHafizProfile() {
    return t("journeyHafizProfile");
  },
  get journeyMemberSince() {
    return t("journeyMemberSince");
  },
  get journeyStreak() {
    return t("journeyStreak");
  },
  get journeyLongestStreak() {
    return t("journeyLongestStreak");
  },
  get journeyLastRead() {
    return t("journeyLastRead");
  },
  get journeyActivity() {
    return t("journeyActivity");
  },
  get journeyHifz() {
    return t("journeyHifz");
  },
  get journeyMemorized() {
    return t("journeyMemorized");
  },
  get journeyLearning() {
    return t("journeyLearning");
  },
  get journeyTarget() {
    return t("journeyTarget");
  },
  get journeyOnPace() {
    return t("journeyOnPace");
  },
  get journeyBehind() {
    return t("journeyBehind");
  },
  get journeyNoTarget() {
    return t("journeyNoTarget");
  },
  get journeyStages() {
    return t("journeyStages");
  },
  get journeyAchievements() {
    return t("journeyAchievements");
  },
  get journeyNoBadges() {
    return t("journeyNoBadges");
  },
  get journeyLessons() {
    return t("journeyLessons");
  },
  get journeyDailyReflection() {
    return t("journeyDailyReflection");
  },
  get journeyPlanHistory() {
    return t("journeyPlanHistory");
  },
  get journeyPlanDay() {
    return t("journeyPlanDay");
  },
  learnerSince: (gregorian: string, hijri: string) =>
    t("learnerSince", { gregorian, hijri }),
  get learnerEdit() {
    return t("learnerEdit");
  },
  get khatmahTitle() {
    return t("khatmahTitle");
  },
  get khatmahCaption() {
    return t("khatmahCaption");
  },
  khatmahRead: (read: number) => t("khatmahRead", { read }),
  khatmahRemaining: (n: number) => t("khatmahRemaining", { n }),
  khatmahLabel: (complete: number, read: number) =>
    t("khatmahLabel", { complete, read }),
  get khatmahEstimate() {
    return t("khatmahEstimate");
  },
  get progressHistory() {
    return t("progressHistory");
  },
  progressShow: (title: string) => t("progressShow", { title }),
  progressHide: (title: string) => t("progressHide", { title }),
  get dailyGoal() {
    return t("dailyGoal");
  },
  get unitAyat() {
    return t("unitAyat");
  },
  get unitPages() {
    return t("unitPages");
  },
  get unitMinutes() {
    return t("unitMinutes");
  },
  get decreaseAmount() {
    return t("decreaseAmount");
  },
  get increaseAmount() {
    return t("increaseAmount");
  },
  get startFrom() {
    return t("startFrom");
  },
  get startWhereReading() {
    return t("startWhereReading");
  },
  get chooseSurah() {
    return t("chooseSurah");
  },
  get startPortionHere() {
    return t("startPortionHere");
  },
  get portionStartsHere() {
    return t("portionStartsHere");
  },
  get changePortion() {
    return t("changePortion");
  },
  amountPerDay: (amount: string) => t("amountPerDay", { amount }),
  get todaysGoal() {
    return t("todaysGoal");
  },
  get goalDone() {
    return t("goalDone");
  },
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
  get goFurther() {
    return t("goFurther");
  },
  allStreamsFlowed: (n: number) => t("allStreamsFlowed", { n }),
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
  get skip() {
    return t("skip");
  },
  nextStep: (label: string) => t("nextStep", { label }),
  get finish() {
    return t("finish");
  },
  get startSession() {
    return t("startSession");
  },
  continueSession: (i: number, n: number) => t("continueSession", { i, n }),
  get sessionDoneToday() {
    return t("sessionDoneToday");
  },
  get sessionDone() {
    return t("sessionDone");
  },
  get sessionDoneButton() {
    return t("sessionDoneButton");
  },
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
  get relatedWords() {
    return t("relatedWords");
  },
  get wordGrammarTitle() {
    return t("wordGrammarTitle");
  },
  get wordActionsTitle() {
    return t("wordActionsTitle");
  },
  appearsTimes: (n: number, forms: number) => t("appearsTimes", { n, forms }),
  rootCounts: (n: number, forms: number) => t("rootCounts", { n, forms }),
  countTimes: (n: number) => t("countTimes", { n }),
  rootWordsInAyat: (words: number, ayat: number) => t("rootWordsInAyat", { words, ayat }),
  get rootEveryPlace() {
    return t("rootEveryPlace");
  },
  get rootAcrossSurahs() {
    return t("rootAcrossSurahs");
  },
  rootAcrossSpoken: (surahs: number) => t("rootAcrossSpoken", { surahs }),
  rootTheWords: (n: number) => t("rootTheWords", { n }),
  get rootInItsAyat() {
    return t("rootInItsAyat");
  },
  get rootsCredit() {
    return t("rootsCredit");
  },
  get rootMeanings() {
    return t("rootMeanings");
  },
  get rootNoForms() {
    return t("rootNoForms");
  },
  get rootNoFormsBody() {
    return t("rootNoFormsBody");
  },
  learnIntro: (stages: number, lessons: number) => t("learnIntro", { stages, lessons }),
  get learnWordsTile() {
    return t("learnWordsTile");
  },
  get learnWordsTileSub() {
    return t("learnWordsTileSub");
  },
  get learnGrammarTile() {
    return t("learnGrammarTile");
  },
  learnGrammarTileSub: (n: number) => t("learnGrammarTileSub", { n }),
  get grammarHomeTitle() {
    return t("grammarHomeTitle");
  },
  grammarHomeSub: (n: number) => t("grammarHomeSub", { n }),
  lessonTeachStep: (n: number, total: number) => t("lessonTeachStep", { n, total }),
  lessonPracticeStep: (n: number, total: number) => t("lessonPracticeStep", { n, total }),
  get lessonReadStep() {
    return t("lessonReadStep");
  },
  lessonReadBody: (ref: string) => t("lessonReadBody", { ref }),
  get lessonRoot() {
    return t("lessonRoot");
  },
  lessonRootOccurs: (n: number) => t("lessonRootOccurs", { n }),
  get lessonNextWord() {
    return t("lessonNextWord");
  },
  get lessonStartPractice() {
    return t("lessonStartPractice");
  },
  get lessonReadInAyah() {
    return t("lessonReadInAyah");
  },
  get lessonComplete() {
    return t("lessonComplete");
  },
  get lessonSaving() {
    return t("lessonSaving");
  },
  get lessonNotFound() {
    return t("lessonNotFound");
  },
  lessonListen: (ref: string) => t("lessonListen", { ref }),
  get lessonPause() {
    return t("lessonPause");
  },
  get lessonKnown() {
    return t("lessonKnown");
  },
  get lessonUpcoming() {
    return t("lessonUpcoming");
  },
  get lessonLearnedHere() {
    return t("lessonLearnedHere");
  },
  get lessonPreviewWord() {
    return t("lessonPreviewWord");
  },
  get lessonSaveError() {
    return t("lessonSaveError");
  },
  lessonProgressLabel: (n: number, total: number) => t("lessonProgressLabel", { n, total }),
  get lessonCompleteTitle() {
    return t("lessonCompleteTitle");
  },
  lessonCompletePlace: (n: number, total: number, stage: string) => t("lessonCompletePlace", { n, total, stage }),
  lessonAyatOpen: (n: number) => t("lessonAyatOpen", { n }),
  lessonItemsAdded: (n: number) => t("lessonItemsAdded", { n }),
  lessonOccurrences: (n: number) => t("lessonOccurrences", { n }),
  readSurah: (ref: string) => t("readSurah", { ref }),
  get backToLessons() {
    return t("backToLessons");
  },
  get quizNotQuite() {
    return t("quizNotQuite");
  },
  quizRightAnswer: (answer: string) => t("quizRightAnswer", { answer }),
  get wordPathIntro() {
    return t("wordPathIntro");
  },
  wordPathNewLeft: (n: number) => t("wordPathNewLeft", { n }),
  get wordPathPerDay() {
    return t("wordPathPerDay");
  },
  get wordPathPerDayLess() {
    return t("wordPathPerDayLess");
  },
  get wordPathPerDayMore() {
    return t("wordPathPerDayMore");
  },
  get wordPathLimitError() {
    return t("wordPathLimitError");
  },
  get wordPathLimitReached() {
    return t("wordPathLimitReached");
  },
  get wordPathLimitTryLater() {
    return t("wordPathLimitTryLater");
  },
  wordPathStage: (n: number) => t("wordPathStage", { n }),
  get wordPathLocked() {
    return t("wordPathLocked");
  },
  get wordPathStageDone() {
    return t("wordPathStageDone");
  },
  get wordPathStageLocked() {
    return t("wordPathStageLocked");
  },
  wordPathRank: (n: number) => t("wordPathRank", { n }),
  wordPathSurahs: (n: number) => t("wordPathSurahs", { n }),
  get wordPathPlayLabel() {
    return t("wordPathPlayLabel");
  },
  get wordPathPlay() {
    return t("wordPathPlay");
  },
  wordPathRelated: (root: string) => t("wordPathRelated", { root }),
  get wordPathInPath() {
    return t("wordPathInPath");
  },
  get wordPathStart() {
    return t("wordPathStart");
  },
  wordPathListTitle: (stage: number, total: number) => t("wordPathListTitle", { stage, total }),
  get wordPathNoWords() {
    return t("wordPathNoWords");
  },
  get wordPathNoWordsLocked() {
    return t("wordPathNoWordsLocked");
  },
  get wordPathLoadMore() {
    return t("wordPathLoadMore");
  },
  get wordPathCaughtUp() {
    return t("wordPathCaughtUp");
  },
  get wordPathNothingDue() {
    return t("wordPathNothingDue");
  },
  get wordPathReveal() {
    return t("wordPathReveal");
  },
  get wordPathSaveError() {
    return t("wordPathSaveError");
  },
  get wordPathRetrySave() {
    return t("wordPathRetrySave");
  },
  wordPathReviewCount: (n: number) => t("wordPathReviewCount", { n }),
  get wordRateAgain() {
    return t("wordRateAgain");
  },
  get wordRateHard() {
    return t("wordRateHard");
  },
  get wordRateGood() {
    return t("wordRateGood");
  },
  get wordRateEasy() {
    return t("wordRateEasy");
  },
  stageNumber: (n: number) => t("stageNumber", { n }),
  stageProgress: (done: number, total: number) => t("stageProgress", { done, total }),
  get stageDone() {
    return t("stageDone");
  },
  get stageShowLessons() {
    return t("stageShowLessons");
  },
  get stageHideLessons() {
    return t("stageHideLessons");
  },
  stageProgressBar: (done: number, total: number) => t("stageProgressBar", { done, total }),
  get startHere() {
    return t("startHere");
  },
  lessonMinutes: (n: number) => t("lessonMinutes", { n }),
  get startLesson() {
    return t("startLesson");
  },
  get lessonDone() {
    return t("lessonDone");
  },
  get lessonNext() {
    return t("lessonNext");
  },
  get learnNoLessons() {
    return t("learnNoLessons");
  },
  get learnProgressError() {
    return t("learnProgressError");
  },
  get reviewTitle() {
    return t("reviewTitle");
  },
  reviewPosition: (n: number, total: number) => t("reviewPosition", { n, total }),
  reviewAyahTitle: (surah: string, n: number) => t("reviewAyahTitle", { surah, n }),
  get reciteFromMemory() {
    return t("reciteFromMemory");
  },
  get reviewPrompt() {
    return t("reviewPrompt");
  },
  get reveal() {
    return t("reveal");
  },
  get reviewStruggled() {
    return t("reviewStruggled");
  },
  get reviewRemembered() {
    return t("reviewRemembered");
  },
  reviewScore: (good: number, total: number) => t("reviewScore", { good, total }),
  get reviewSummaryBody() {
    return t("reviewSummaryBody");
  },
  get reviewEndTitle() {
    return t("reviewEndTitle");
  },
  get reviewEndBody() {
    return t("reviewEndBody");
  },
  get reviewKeepGoing() {
    return t("reviewKeepGoing");
  },
  get reviewEnd() {
    return t("reviewEnd");
  },
  get reviewSaveError() {
    return t("reviewSaveError");
  },
  get reviewClose() {
    return t("reviewClose");
  },
  playAyah: (ref: string) => t("playAyah", { ref }),
  get ayahGridHint() {
    return t("ayahGridHint");
  },
  ayahCell: (n: number, status: string) => t("ayahCell", { n, status }),
  ayahCellHint: (status: string) => t("ayahCellHint", { status }),
  get targetSheetTitle() {
    return t("targetSheetTitle");
  },
  get targetKindJuz() {
    return t("targetKindJuz");
  },
  get targetKindSurahs() {
    return t("targetKindSurahs");
  },
  get targetJuzField() {
    return t("targetJuzField");
  },
  get targetFromSurah() {
    return t("targetFromSurah");
  },
  get targetToSurah() {
    return t("targetToSurah");
  },
  get targetPace() {
    return t("targetPace");
  },
  get targetPaceHint() {
    return t("targetPaceHint");
  },
  get clearTarget() {
    return t("clearTarget");
  },
  targetSurahChoice: (label: string, value: string) => t("targetSurahChoice", { label, value }),
  get targetNotChosen() {
    return t("targetNotChosen");
  },
  get targetErrJuz() {
    return t("targetErrJuz");
  },
  get targetErrBoth() {
    return t("targetErrBoth");
  },
  get targetErrRange() {
    return t("targetErrRange");
  },
  get targetErrOrder() {
    return t("targetErrOrder");
  },
  get targetErrPace() {
    return t("targetErrPace");
  },
  get targetErrSave() {
    return t("targetErrSave");
  },
  get targetErrClear() {
    return t("targetErrClear");
  },
  get setTarget() {
    return t("setTarget");
  },
  get setTargetBody() {
    return t("setTargetBody");
  },
  get targetLabelTitle() {
    return t("targetLabelTitle");
  },
  targetJuz: (n: number) => t("targetJuz", { n }),
  targetSurah: (name: string) => t("targetSurah", { name }),
  targetSurahs: (from: string, to: string) => t("targetSurahs", { from, to }),
  targetBehind: (n: number) => t("targetBehind", { n }),
  targetProgress: (label: string) => t("targetProgress", { label }),
  tileAyat: (label: string, n: number) => t("tileAyat", { label, n }),
  get skyCaption() {
    return t("skyCaption");
  },
  skyStar: (name: string, memorized: number, total: number) => t("skyStar", { name, memorized, total }),
  startReviewDue: (n: number) => t("startReviewDue", { n }),
  get yourMemorizing() {
    return t("yourMemorizing");
  },
  get reciteBody() {
    return t("reciteBody");
  },
  get reciteReady() {
    return t("reciteReady");
  },
  get reciteTapMic() {
    return t("reciteTapMic");
  },
  get reciteListening() {
    return t("reciteListening");
  },
  reciteProgress: (said: number, total: number) => t("reciteProgress", { said, total }),
  reciteHelped: (n: number) => t("reciteHelped", { n }),
  get reciteNoHelp() {
    return t("reciteNoHelp");
  },
  reciteAllDone: (n: number) => t("reciteAllDone", { n }),
  get reciteStart() {
    return t("reciteStart");
  },
  get reciteStop() {
    return t("reciteStop");
  },
  get reciteShowWord() {
    return t("reciteShowWord");
  },
  get reciteStartAgain() {
    return t("reciteStartAgain");
  },
  reciteHiddenWord: (n: number) => t("reciteHiddenWord", { n }),
  reciteCurrentWord: (n: number) => t("reciteCurrentWord", { n }),
  get reciteHelpedWord() {
    return t("reciteHelpedWord");
  },
  get reciteUnavailable() {
    return t("reciteUnavailable");
  },
  get reciteNeedsDownload() {
    return t("reciteNeedsDownload");
  },
  get reciteDownload() {
    return t("reciteDownload");
  },
  get reciteDenied() {
    return t("reciteDenied");
  },
  get reciteOpenSettings() {
    return t("reciteOpenSettings");
  },
  get recitePrivacy() {
    return t("recitePrivacy");
  },
  get learnAddProfile() {
    return t("learnAddProfile");
  },
  get guestTryEyebrow() {
    return t("guestTryEyebrow");
  },
  get guestTryTitle() {
    return t("guestTryTitle");
  },
  get guestTryBody() {
    return t("guestTryBody");
  },
  guestTryLesson: (title: string) => t("guestTryLesson", { title }),
  get wordsHomeTitle() {
    return t("wordsHomeTitle");
  },
  get wordsHomeSub() {
    return t("wordsHomeSub");
  },
  get quickPracticeBody() {
    return t("quickPracticeBody");
  },
  seeRootWords: (n: number) => t("seeRootWords", { n }),
  get ayahLoadFailed() {
    return t("ayahLoadFailed");
  },
  get rootsUnavailable() {
    return t("rootsUnavailable");
  },
  get noRoot() {
    return t("noRoot");
  },
  get studyHint() {
    return t("studyHint");
  },
  ayahLabel: (n: number) => t("ayahLabel", { n }),
  get wordMore() {
    return t("wordMore");
  },
  wordMoreLabel: (word: string) => t("wordMoreLabel", { word }),
  get wordTapAgain() {
    return t("wordTapAgain");
  },
  get wordFocusClose() {
    return t("wordFocusClose");
  },
  knownSummary: (n: number, total: number) => t("knownSummary", { n, total }),
  get rootThreadHint() {
    return t("rootThreadHint");
  },
  creditTranslation: (name: string) => t("creditTranslation", { name }),
  get creditWordsAndRoots() {
    return t("creditWordsAndRoots");
  },
  get seeAll() {
    return t("seeAll");
  },
  seeAllOccurrences: (n: number) => t("seeAllOccurrences", { n }),
  seeAllOccurrencesLabel: (n: number) => t("seeAllOccurrencesLabel", { n }),
  get wordStudyTitle() {
    return t("wordStudyTitle");
  },
  wordStudySurahHeader: (n: number, name: string, count: number) =>
    t("wordStudySurahHeader", { n, name, count }),
  get wordStudyEmpty() {
    return t("wordStudyEmpty");
  },
  get addToPractice() {
    return t("addToPractice");
  },
  get inPractice() {
    return t("inPractice");
  },
  get ayahActionsTitle() {
    return t("ayahActionsTitle");
  },
  ayahRef: (surah: string, n: number) => t("ayahRef", { surah, n }),
  surahNumber: (n: number) => t("surahNumber", { n }),
  get playFromHere() {
    return t("playFromHere");
  },
  get practiceInPlayground() {
    return t("practiceInPlayground");
  },
  get copyShareText() {
    return t("copyShareText");
  },
  get shareAyah() {
    return t("shareAyah");
  },
  get markDone() {
    return t("markDone");
  },
  get rootsTab() {
    return t("rootsTab");
  },
  get memoStart() {
    return t("memoStart");
  },
  get memoLearningTap() {
    return t("memoLearningTap");
  },
  get memoMemorized() {
    return t("memoMemorized");
  },
  get hifzTitle() {
    return t("hifzTitle");
  },
  hifzSurahProgress: (surah: string, memorized: number, learning: number, total: number) => t("hifzSurahProgress", { surah, memorized, learning, total }),
  hifzSurahProgressNoTotal: (memorized: number, learning: number) => t("hifzSurahProgressNoTotal", { memorized, learning }),
  hifzStatus: (stage: string) => t("hifzStatus", { stage }),
  hifzStageChip: (stage: string) => t("hifzStageChip", { stage }),
  hifzStageSpoken: (stage: string) => t("hifzStageSpoken", { stage }),
  get hifzStageGroup() {
    return t("hifzStageGroup");
  },
  hifzRepetitions: (done: number, target: number) => t("hifzRepetitions", { done, target }),
  hifzRepTarget: (n: number) => t("hifzRepTarget", { n }),
  get hifzRepDecrease() {
    return t("hifzRepDecrease");
  },
  get hifzRepLog() {
    return t("hifzRepLog");
  },
  get hifzRepRecited() {
    return t("hifzRepRecited");
  },
  hifzLoop: (n: number) => t("hifzLoop", { n }),
  hifzLoopSpoken: (n: number) => t("hifzLoopSpoken", { n }),
  hifzReviews: (n: number, when: string) => t("hifzReviews", { n, when }),
  get hifzNotScheduled() {
    return t("hifzNotScheduled");
  },
  get hifzDueToday() {
    return t("hifzDueToday");
  },
  get hifzDueTomorrow() {
    return t("hifzDueTomorrow");
  },
  hifzDueInDays: (n: number) => t("hifzDueInDays", { n }),
  hifzLast: (rating: string) => t("hifzLast", { rating }),
  hifzRating: (rating: string) => t("hifzRating", { rating }),
  hifzRateSpoken: (rating: string) => t("hifzRateSpoken", { rating }),
  get wordsAndRoots() {
    return t("wordsAndRoots");
  },
  get highlightAyah() {
    return t("highlightAyah");
  },
  get highlightWord() {
    return t("highlightWord");
  },
  get removeHighlight() {
    return t("removeHighlight");
  },
  get rootOfTheDay() {
    return t("rootOfTheDay");
  },
  get done() {
    return t("done");
  },
  get keepReading() {
    return t("keepReading");
  },
  get streamJoined() {
    return t("streamJoined");
  },
  get joinedRiver() {
    return t("joinedRiver");
  },
  get riverHint() {
    return t("riverHint");
  },
  weekDrops: (done: number, days: number, open: boolean) =>
    t("weekDrops", { done, days, open: String(open) }),
  continueFrom: (surah: string, ayah: number | null) =>
    ayah ? t("continueFrom", { surah, ayah }) : surah,
  review: (n: number) => t("review", { n }),
  get continueReading() {
    return t("continueReading");
  },
  get todayPortion() {
    return t("todayPortion");
  },
  get startReading() {
    return t("startReading");
  },
  get doneToday() {
    return t("doneToday");
  },
  portionReadFor: (amount: string) => t("portionReadFor", { amount }),
  portionSummary: (amount: string, min: number) =>
    t("portionSummary", { amount, min }),
  portionRangeAcross: (
    surahFrom: string,
    from: number,
    surahTo: string,
    to: number,
  ) => t("portionRangeAcross", { surahFrom, from, surahTo, to }),
  get exploreReflect() {
    return t("exploreReflect");
  },
  get riverTitle() {
    return Object.freeze({
      afterFajr: t("riverTitle.afterFajr"),
      midday: t("riverTitle.midday"),
      maghrib: t("riverTitle.maghrib"),
      night: t("riverTitle.night"),
    });
  },
  familyWeek: (n: number) => t("familyWeek", { n }),
  get restDay() {
    return t("restDay");
  },
  get noGoal() {
    return t("noGoal");
  },
  get setGoal() {
    return t("setGoal");
  },
  get setGoalWeb() {
    return t("setGoalWeb");
  },
  get startStreak() {
    return t("startStreak");
  },
  get saveGoal() {
    return t("saveGoal");
  },
  daysFlowingLabel: (n: number) => t("daysFlowingLabel", { n }),
  byHeartLabel: (n: number) => t("byHeartLabel", { n }),
  ofTargetLabel: (target: string) => t("ofTargetLabel", { target }),
  get couldNotLoad() {
    return t("couldNotLoad");
  },
  get journeyHint() {
    return t("journeyHint");
  },
  removeWarning: (name: string) => t("removeWarning", { name }),
  historyDrops: (done: number, days: number, open: boolean) =>
    t("historyDrops", { done, days, open: String(open) }),
  get restDays() {
    return t("restDays");
  },
  get restDaysValue() {
    return t("restDaysValue");
  },
  get savesAsYouGo() {
    return t("savesAsYouGo");
  },
  get saveGoalFailed() {
    return t("saveGoalFailed");
  },
  get settingsAppearance() {
    return t("settingsAppearance");
  },
  get settingsFamilyAccount() {
    return t("settingsFamilyAccount");
  },
  get settingsAbout() {
    return t("settingsAbout");
  },
  get settingsDanger() {
    return t("settingsDanger");
  },
  get settingsTheme() {
    return t("settingsTheme");
  },
  get settingsMode() {
    return t("settingsMode");
  },
  get settingsReduceGlass() {
    return t("settingsReduceGlass");
  },
  get settingsReduceGlassHint() {
    return t("settingsReduceGlassHint");
  },
  get settingsGlass() {
    return t("settingsGlass");
  },
  get settingsGlassHint() {
    return t("settingsGlassHint");
  },
  get settingsGlassMinimal() {
    return t("settingsGlassMinimal");
  },
  get settingsGlassBalanced() {
    return t("settingsGlassBalanced");
  },
  get settingsGlassImmersive() {
    return t("settingsGlassImmersive");
  },
  get customizeTitle() {
    return t("customizeTitle");
  },
  get customizeHint() {
    return t("customizeHint");
  },
  get customizePreview() {
    return t("customizePreview");
  },
  get customizePreviewNote() {
    return t("customizePreviewNote");
  },
  get customizePresets() {
    return t("customizePresets");
  },
  get customizeAccent() {
    return t("customizeAccent");
  },
  get customizeInterface() {
    return t("customizeInterface");
  },
  get customizeReading() {
    return t("customizeReading");
  },
  get customizeApply() {
    return t("customizeApply");
  },
  get customizeApplied() {
    return t("customizeApplied");
  },
  get customizeUndo() {
    return t("customizeUndo");
  },
  get presetMinimal() {
    return t("presetMinimal");
  },
  get presetMinimalHint() {
    return t("presetMinimalHint");
  },
  get presetClassic() {
    return t("presetClassic");
  },
  get presetClassicHint() {
    return t("presetClassicHint");
  },
  get presetMidnight() {
    return t("presetMidnight");
  },
  get presetMidnightHint() {
    return t("presetMidnightHint");
  },
  get presetImmersive() {
    return t("presetImmersive");
  },
  get presetImmersiveHint() {
    return t("presetImmersiveHint");
  },
  get presetFocus() {
    return t("presetFocus");
  },
  get presetFocusHint() {
    return t("presetFocusHint");
  },
  get accentTheme() {
    return t("accentTheme");
  },
  get accentChampagne() {
    return t("accentChampagne");
  },
  get accentRoseGold() {
    return t("accentRoseGold");
  },
  get accentCopper() {
    return t("accentCopper");
  },
  get accentAmber() {
    return t("accentAmber");
  },
  get accentGarnet() {
    return t("accentGarnet");
  },
  get accentPlum() {
    return t("accentPlum");
  },
  get accentLavender() {
    return t("accentLavender");
  },
  get accentSilver() {
    return t("accentSilver");
  },
  get customizeMushafStyle() {
    return t("customizeMushafStyle");
  },
  get customizeMushafStyleHint() {
    return t("customizeMushafStyleHint");
  },
  get customizeStudyNote() {
    return t("customizeStudyNote");
  },
  get customizeReadTab() {
    return t("customizeReadTab");
  },
  get customizeOpensOn() {
    return t("customizeOpensOn");
  },
  get customizeArabicNames() {
    return t("customizeArabicNames");
  },
  get customizeArabicNamesHint() {
    return t("customizeArabicNamesHint");
  },
  get customizeWords() {
    return t("customizeWords");
  },
  get customizeSessionLength() {
    return t("customizeSessionLength");
  },
  get customizeSessionAsk() {
    return t("customizeSessionAsk");
  },
  get customizeSessionHint() {
    return t("customizeSessionHint");
  },
  get customizeGrammar() {
    return t("customizeGrammar");
  },
  get customizeArabicTerms() {
    return t("customizeArabicTerms");
  },
  get customizeArabicTermsHint() {
    return t("customizeArabicTermsHint");
  },
  get previewSampleTitle() {
    return t("previewSampleTitle");
  },
  get settingsHaptics() {
    return t("settingsHaptics");
  },
  get settingsHapticsHint() {
    return t("settingsHapticsHint");
  },
  get settingsShowStats() {
    return t("settingsShowStats");
  },
  get settingsShowStatsHint() {
    return t("settingsShowStatsHint");
  },
  get settingsResetTips() {
    return t("settingsResetTips");
  },
  get settingsResetTipsHint() {
    return t("settingsResetTipsHint");
  },
  get settingsTipsReset() {
    return t("settingsTipsReset");
  },
  emptySearchTitle: (query: string) => t("emptySearchTitle", { query }),
  get emptySearchMessage() {
    return t("emptySearchMessage");
  },
  get emptySearchPrompt() {
    return t("emptySearchPrompt");
  },
  get emptySearchExamples() {
    return t("emptySearchExamples");
  },
  get emptyWordsTitle() {
    return t("emptyWordsTitle");
  },
  get emptyWordsMessage() {
    return t("emptyWordsMessage");
  },
  get emptyWordStudyTitle() {
    return t("emptyWordStudyTitle");
  },
  get emptyWordStudyMessage() {
    return t("emptyWordStudyMessage");
  },
  get clearFilter() {
    return t("clearFilter");
  },
  get practiceEmptyTitle() {
    return t("practiceEmptyTitle");
  },
  get practiceEmptyMessage() {
    return t("practiceEmptyMessage");
  },
  get openReader() {
    return t("openReader");
  },
  get reviewEmptyTitle() {
    return t("reviewEmptyTitle");
  },
  get reviewEmptyMessage() {
    return t("reviewEmptyMessage");
  },
  get noBookmarksTitle() {
    return t("noBookmarksTitle");
  },
  get noBookmarksMessage() {
    return t("noBookmarksMessage");
  },
  get noReflectionsTitle() {
    return t("noReflectionsTitle");
  },
  get noReflectionsMessage() {
    return t("noReflectionsMessage");
  },
  get noMemorizeTitle() {
    return t("noMemorizeTitle");
  },
  get noMemorizeMessage() {
    return t("noMemorizeMessage");
  },
  get readerTip() {
    return t("readerTip");
  },
  get tafsirTip() {
    return t("tafsirTip");
  },
  get practiceTip() {
    return t("practiceTip");
  },
  get dismissTip() {
    return t("dismissTip");
  },
  get errorTafsir() {
    return t("errorTafsir");
  },
  get errorWord() {
    return t("errorWord");
  },
  get errorAyah() {
    return t("errorAyah");
  },
  get errorSurah() {
    return t("errorSurah");
  },
  get errorVerses() {
    return t("errorVerses");
  },
  get errorReciters() {
    return t("errorReciters");
  },
  get errorPractice() {
    return t("errorPractice");
  },
  get errorReview() {
    return t("errorReview");
  },
  get errorReflection() {
    return t("errorReflection");
  },
  get errorMemorize() {
    return t("errorMemorize");
  },
  get errorAudio() {
    return t("errorAudio");
  },
  get errorJuz() {
    return t("errorJuz");
  },
  get errorToday() {
    return t("errorToday");
  },
  get retry() {
    return t("retry");
  },
  get errorTitle() {
    return t("errorTitle");
  },
  get grammarPlaygroundTitle() {
    return t("grammarPlaygroundTitle");
  },
  get grammarPlaygroundBody() {
    return t("grammarPlaygroundBody");
  },
  get grammarTopicsHeading() {
    return t("grammarTopicsHeading");
  },
  get wordsHeroNew() {
    return t("wordsHeroNew");
  },
  get wordsMoreWays() {
    return t("wordsMoreWays");
  },
  get wordsAllKnown() {
    return t("wordsAllKnown");
  },
  wordsHeroDue: (n: number) => t("wordsHeroDue", { n }),
  wordsHeroRoot: (letters: string) => t("wordsHeroRoot", { letters }),
  wordsReviewN: (n: number) => t("wordsReviewN", { n }),
  get customizeKhatmah() {
    return t("customizeKhatmah");
  },
  get customizeKhatmahHint() {
    return t("customizeKhatmahHint");
  },
  get khatmahStyleBeads() {
    return t("khatmahStyleBeads");
  },
  get khatmahStyleRing() {
    return t("khatmahStyleRing");
  },
  get khatmahStyleLine() {
    return t("khatmahStyleLine");
  },
  get customizeKhatmahDetails() {
    return t("customizeKhatmahDetails");
  },
  get customizeKhatmahDetailsHint() {
    return t("customizeKhatmahDetailsHint");
  },
  get reciterSearch() {
    return t("reciterSearch");
  },
  get reciterCurrent() {
    return t("reciterCurrent");
  },
  get reciterRights() {
    return t("reciterRights");
  },
  reciterNoMatch: (query: string) => t("reciterNoMatch", { query }),
  get readTitle() {
    return t("readTitle");
  },
  get readTabSurahs() {
    return t("readTabSurahs");
  },
  get readTabJuz() {
    return t("readTabJuz");
  },
  get readViewLabel() {
    return t("readViewLabel");
  },
  get readOftenRecited() {
    return t("readOftenRecited");
  },
  get readLoading() {
    return t("readLoading");
  },
  readJuzN: (n: number) => t("readJuzN", { n }),
  readJuzProgress: (done: number, total: number) => t("readJuzProgress", { done, total }),
  readJuzStart: (n: number) => t("readJuzStart", { n }),
  readJuzStartsAt: (n: number, surah: string, key: string) => t("readJuzStartsAt", { n, surah, key }),
  readJuzToggle: (n: number, open: boolean) => t("readJuzToggle", { n, open: String(open) }),
  readPageN: (n: number) => t("readPageN", { n }),
  readOpenSurah: (name: string) => t("readOpenSurah", { name }),
  readSurahRow: (n: number, name: string, detail: string, page: number) => t("readSurahRow", { n, name, detail, page }),
  get statThisWeek() {
    return t("statThisWeek");
  },
  get statStreak() {
    return t("statStreak");
  },
  get statAyat() {
    return t("statAyat");
  },
  get statPoints() {
    return t("statPoints");
  },
  get statTime() {
    return t("statTime");
  },
  get statCompleted() {
    return t("statCompleted");
  },
  verseAt: (n: number) => t("verseAt", { n }),
  continueFromVerse: (n: number) => t("continueFromVerse", { n }),
  versesPlace: (n: number, place: string) => t("versesPlace", { n, place }),
  completedVerses: (n: number) => t("completedVerses", { n }),
  get readToday() {
    return t("readToday");
  },
  get readYesterday() {
    return t("readYesterday");
  },
  get savedPlace() {
    return t("savedPlace");
  },
  get noPoints() {
    return t("noPoints");
  },
  get pointsSuffix() {
    return t("pointsSuffix");
  },
  get ayatSuffix() {
    return t("ayatSuffix");
  },
  ofAyat: (read: number, total: number) => t("ofAyat", { read, total }),
  get comingSoon() {
    return t("comingSoon");
  },
  get settingsReading() {
    return t("settingsReading");
  },
  get settingsPrayerTimes() {
    return t("settingsPrayerTimes");
  },
  get settingsPrayerNotifications() {
    return t("settingsPrayerNotifications");
  },
  get settingsTitle() {
    return t("settingsTitle");
  },
  get settingsCommunity() {
    return t("settingsCommunity");
  },
  get settingsDonate() {
    return t("settingsDonate");
  },
  get settingsDonateHint() {
    return t("settingsDonateHint");
  },
  get settingsAboutGroup() {
    return t("settingsAboutGroup");
  },
  get settingsProfileGroup() {
    return t("settingsProfileGroup");
  },
  get shareMessage() {
    return t("shareMessage");
  },
  get settingsReader() {
    return t("settingsReader");
  },
  get settingsReaderHint() {
    return t("settingsReaderHint");
  },
  get settingsDailyGoal() {
    return t("settingsDailyGoal");
  },
  get settingsCounter() {
    return t("settingsCounter");
  },
  get settingsCompletion() {
    return t("settingsCompletion");
  },
  get settingsNotifications() {
    return t("settingsNotifications");
  },
  get settingsDownloads() {
    return t("settingsDownloads");
  },
  get settingsLanguage() {
    return t("settingsLanguage");
  },
  get settingsAppVersion() {
    return t("settingsAppVersion");
  },
  settingsAppVersionValue: (version: string) =>
    t("settingsAppVersionValue", { version }),
  get prayerCity() {
    return t("prayerCity");
  },
  get prayerCurrentLocation() {
    return t("prayerCurrentLocation");
  },
  get prayerCurrentLocationHint() {
    return t("prayerCurrentLocationHint");
  },
  prayerLocationDenied: (city: string) => t("prayerLocationDenied", { city }),
  prayerLocationUnavailable: (city: string) =>
    t("prayerLocationUnavailable", { city }),
  get prayerLocationLoading() {
    return t("prayerLocationLoading");
  },
  get prayerUsingDeviceLocation() {
    return t("prayerUsingDeviceLocation");
  },
  prayerCityHint: (country: string) => t("prayerCityHint", { country }),
  get prayerCalculationMethod() {
    return t("prayerCalculationMethod");
  },
  get prayerAsrCalculation() {
    return t("prayerAsrCalculation");
  },
  get prayerHijriAdjustment() {
    return t("prayerHijriAdjustment");
  },
  get prayerReminder() {
    return t("prayerReminder");
  },
  get prayerReminderHint() {
    return t("prayerReminderHint");
  },
  prayerReminderAccessibilityLabel: (prayer: string) =>
    t("prayerReminderAccessibilityLabel", { prayer }),
  get prayerReminderTiming() {
    return t("prayerReminderTiming");
  },
  get prayerColours() {
    return t("prayerColours");
  },
  get prayerColourAccent() {
    return t("prayerColourAccent");
  },
  get prayerColourHighlight() {
    return t("prayerColourHighlight");
  },
  get prayerColourText() {
    return t("prayerColourText");
  },
  get prayerColourHue() {
    return t("prayerColourHue");
  },
  get prayerColourSaturation() {
    return t("prayerColourSaturation");
  },
  get prayerColourBrightness() {
    return t("prayerColourBrightness");
  },
  prayerColourReset: (slot: string) => t("prayerColourReset", { slot }),
  get prayerColourResetAll() {
    return t("prayerColourResetAll");
  },
  get prayerColourLowContrast() {
    return t("prayerColourLowContrast");
  },
  prayerColourSlider: (slot: string, adjustment: string) =>
    t("prayerColourSlider", { slot, adjustment }),
  get prayerAsrStandard() {
    return t("prayerAsrStandard");
  },
  get prayerAsrHanafi() {
    return t("prayerAsrHanafi");
  },
  get prayerHijriMinusOne() {
    return t("prayerHijriMinusOne");
  },
  get prayerHijriZero() {
    return t("prayerHijriZero");
  },
  get prayerHijriPlusOne() {
    return t("prayerHijriPlusOne");
  },
  get prayerReminderAtTime() {
    return t("prayerReminderAtTime");
  },
  prayerReminderMinutes: (minutes: number) =>
    t("prayerReminderMinutes", { minutes }),
  get prayerMethodMwl() {
    return t("prayerMethodMwl");
  },
  get prayerMethodIsna() {
    return t("prayerMethodIsna");
  },
  get prayerMethodUmmAlQura() {
    return t("prayerMethodUmmAlQura");
  },
  get prayerMethodEgyptian() {
    return t("prayerMethodEgyptian");
  },
  get prayerMethodKarachi() {
    return t("prayerMethodKarachi");
  },
  get prayerMethodMoonsighting() {
    return t("prayerMethodMoonsighting");
  },
  get prayerMethodDubai() {
    return t("prayerMethodDubai");
  },
  get prayerMethodQatar() {
    return t("prayerMethodQatar");
  },
  get prayerMethodKuwait() {
    return t("prayerMethodKuwait");
  },
  get prayerMethodSingapore() {
    return t("prayerMethodSingapore");
  },
  get prayerMethodTurkey() {
    return t("prayerMethodTurkey");
  },
  get prayerMethodTehran() {
    return t("prayerMethodTehran");
  },
  get prayerHighLatitude() {
    return t("prayerHighLatitude");
  },
  get prayerFajr() {
    return t("prayerFajr");
  },
  get prayerDhuhr() {
    return t("prayerDhuhr");
  },
  get prayerAsr() {
    return t("prayerAsr");
  },
  get prayerMaghrib() {
    return t("prayerMaghrib");
  },
  get prayerIsha() {
    return t("prayerIsha");
  },
  get settingsFeedback() {
    return t("settingsFeedback");
  },
  get settingsFeedbackHint() {
    return t("settingsFeedbackHint");
  },
  get settingsContact() {
    return t("settingsContact");
  },
  get settingsContactHint() {
    return t("settingsContactHint");
  },
  get settingsRate() {
    return t("settingsRate");
  },
  get settingsShare() {
    return t("settingsShare");
  },
  get settingsWhatsNew() {
    return t("settingsWhatsNew");
  },
  get settingsPrivacy() {
    return t("settingsPrivacy");
  },
  get settingsTerms() {
    return t("settingsTerms");
  },
  get settingsAcknowledgements() {
    return t("settingsAcknowledgements");
  },
  get settingsProfile() {
    return t("settingsProfile");
  },
  get settingsProfileHint() {
    return t("settingsProfileHint");
  },
  get settingsFamily() {
    return t("settingsFamily");
  },
  get whatsNewTitle() {
    return t("whatsNewTitle");
  },
  get playRange() {
    return t("playRange");
  },
  get playThisAyah() {
    return t("playThisAyah");
  },
  get playFromAyah() {
    return t("playFromAyah");
  },
  get playWholeSurah() {
    return t("playWholeSurah");
  },
  get playThisPage() {
    return t("playThisPage");
  },
  get playCustom() {
    return t("playCustom");
  },
  get fromAyah() {
    return t("fromAyah");
  },
  get toAyah() {
    return t("toAyah");
  },
  get playbackSpeed() {
    return t("playbackSpeed");
  },
  get readerBack() {
    return t("readerBack");
  },
  get readerMap() {
    return t("readerMap");
  },
  get readerTafsir() {
    return t("readerTafsir");
  },
  get tafsir() {
    return t("tafsir");
  },
  get tafsirLevel() {
    return t("tafsirLevel");
  },
  get tafsirBook() {
    return t("tafsirBook");
  },
  get tafsirChooseAyah() {
    return t("tafsirChooseAyah");
  },
  get tafsirFindSurah() {
    return t("tafsirFindSurah");
  },
  tafsirPickAyah: (surah: string) => t("tafsirPickAyah", { surah }),
  get tafsirBackToSurahs() {
    return t("tafsirBackToSurahs");
  },
  get tafsirSimple() {
    return t("tafsirSimple");
  },
  get tafsirModerate() {
    return t("tafsirModerate");
  },
  get tafsirDetailed() {
    return t("tafsirDetailed");
  },
  tafsirAyah: (key: string) => t("tafsirAyah", { key }),
  tafsirAyahs: (range: string) => t("tafsirAyahs", { range }),
  get tafsirPrev() {
    return t("tafsirPrev");
  },
  get tafsirNext() {
    return t("tafsirNext");
  },
  get tafsirEmpty() {
    return t("tafsirEmpty");
  },
  get tafsirReadMore() {
    return t("tafsirReadMore");
  },
  get tafsirReadingControls() {
    return t("tafsirReadingControls");
  },
  get tafsirDecreaseTextSize() {
    return t("tafsirDecreaseTextSize");
  },
  get tafsirIncreaseTextSize() {
    return t("tafsirIncreaseTextSize");
  },
  tafsirTextSize: (percent: number) => t("tafsirTextSize", { percent }),
  get tafsirClassicStyle() {
    return t("tafsirClassicStyle");
  },
  get tafsirPaperStyle() {
    return t("tafsirPaperStyle");
  },
  get tafsirEasyStyle() {
    return t("tafsirEasyStyle");
  },
  get tafsirNightStyle() {
    return t("tafsirNightStyle");
  },
  get tafsirHighContrastStyle() {
    return t("tafsirHighContrastStyle");
  },
  get tafsirArabicQuotes() {
    return t("tafsirArabicQuotes");
  },
  get tafsirLanguage() {
    return t("tafsirLanguage");
  },
  get tafsirLanguageEnglish() {
    return t("tafsirLanguageEnglish");
  },
  get tafsirLanguageArabic() {
    return t("tafsirLanguageArabic");
  },
  get tafsirGlossaryDismiss() {
    return t("tafsirGlossaryDismiss");
  },
  get tafsirArabicChip() {
    return t("tafsirArabicChip");
  },
  get tafsirArabicExpand() {
    return t("tafsirArabicExpand");
  },
  get tafsirArabicCollapse() {
    return t("tafsirArabicCollapse");
  },
  get tafsirListen() {
    return t("tafsirListen");
  },
  get tafsirPauseListening() {
    return t("tafsirPauseListening");
  },
  get tafsirResumeListening() {
    return t("tafsirResumeListening");
  },
  get tafsirStopListening() {
    return t("tafsirStopListening");
  },
  tafsirMinutesRead: (minutes: number) => t("tafsirMinutesRead", { minutes }),
  get tafsirContinueReading() {
    return t("tafsirContinueReading");
  },
  tafsirExplainedWith: (key: string) => t("tafsirExplainedWith", { key }),
  get tafsirTabs() {
    return t("tafsirTabs");
  },
  get translationTab() {
    return t("translationTab");
  },
  get tafsirInfo() {
    return t("tafsirInfo");
  },
  get readerMore() {
    return t("readerMore");
  },
  get readerMeanings() {
    return t("readerMeanings");
  },
  get readerHideMeanings() {
    return t("readerHideMeanings");
  },
  get readerShowMeanings() {
    return t("readerShowMeanings");
  },
  get listen() {
    return t("listen");
  },
  get bookmarkSave() {
    return t("bookmarkSave");
  },
  get readerBookmark() {
    return t("readerBookmark");
  },
  get readerSettingsShort() {
    return t("readerSettingsShort");
  },
  readerPortionProgress: (done: number, total: number) => t("readerPortionProgress", { done, total }),
  get freeroamPlay() {
    return t("freeroamPlay");
  },
  get freeroamBookmarks() {
    return t("freeroamBookmarks");
  },
  get freeroamAutoScroll() {
    return t("freeroamAutoScroll");
  },
  get freeroamShare() {
    return t("freeroamShare");
  },
  get freeroamTranslation() {
    return t("freeroamTranslation");
  },
  translationCardLabel: (verseKey: string) => t("translationCardLabel", { verseKey }),
  get translationCardUnavailable() {
    return t("translationCardUnavailable");
  },
  get freeroamFaster() {
    return t("freeroamFaster");
  },
  get freeroamSlower() {
    return t("freeroamSlower");
  },
  freeroamPace: (minutes: number) => t("freeroamPace", { minutes }),
  freeroamRemaining: (fraction: string, time: string) =>
    t("freeroamRemaining", { fraction, time }),
  get readerShowToolbar() {
    return t("readerShowToolbar");
  },
  get readerClose() {
    return t("readerClose");
  },
  get readerPlayback() {
    return t("readerPlayback");
  },
  get readerSettings() {
    return t("readerSettings");
  },
  get showTranslation() {
    return t("showTranslation");
  },
  get hideTranslation() {
    return t("hideTranslation");
  },
  get readerTextSize() {
    return t("readerTextSize");
  },
  get readerTranslationSize() {
    return t("readerTranslationSize");
  },
  get readerPageStyle() {
    return t("readerPageStyle");
  },
  get readerWordMeanings() {
    return t("readerWordMeanings");
  },
  get readerTranslation() {
    return t("readerTranslation");
  },
  get readerScript() {
    return t("readerScript");
  },
  get readerKeepScreenOn() {
    return t("readerKeepScreenOn");
  },
  get readerTajweed() {
    return t("readerTajweed");
  },
  get readerTajweedScriptNote() {
    return t("readerTajweedScriptNote");
  },
  get readerTajweedLegendLink() {
    return t("readerTajweedLegendLink");
  },
  get readerLayout() {
    return t("readerLayout");
  },
  get readerLayoutWordByWord() {
    return t("readerLayoutWordByWord");
  },
  get readerLayoutMushaf() {
    return t("readerLayoutMushaf");
  },
  get readerLayoutFreeroam() {
    return t("readerLayoutFreeroam");
  },
  get readingMode() {
    return t("readingMode");
  },
  get readerModeStudy() {
    return t("readerModeStudy");
  },
  get readerModeFreeroam() {
    return t("readerModeFreeroam");
  },
  get readerSettingsReading() {
    return t("readerSettingsReading");
  },
  get readerSettingsAppearance() {
    return t("readerSettingsAppearance");
  },
  get readerSettingsText() {
    return t("readerSettingsText");
  },
  get readerSettingsRecitation() {
    return t("readerSettingsRecitation");
  },
  get readerMushafScriptNote() {
    return t("readerMushafScriptNote");
  },
  get readerMushafStyle() {
    return t("readerMushafStyle");
  },
  get readerMushafStyleHint() {
    return t("readerMushafStyleHint");
  },
  get readerWordHighlight() {
    return t("readerWordHighlight");
  },
  get readerHighlightBox() {
    return t("readerHighlightBox");
  },
  get readerHighlightGlow() {
    return t("readerHighlightGlow");
  },
  get readerGlowHint() {
    return t("readerGlowHint");
  },
  get readerGlowColour() {
    return t("readerGlowColour");
  },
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
  get tajweedLegendTitle() {
    return t("tajweedLegendTitle");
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
  get readerSmallerText() {
    return t("readerSmallerText");
  },
  get readerLargerText() {
    return t("readerLargerText");
  },
  get readerSmallerTranslation() {
    return t("readerSmallerTranslation");
  },
  get readerLargerTranslation() {
    return t("readerLargerTranslation");
  },
  get readerEnglishTranslations() {
    return t("readerEnglishTranslations");
  },
  get readerHausaTranslations() {
    return t("readerHausaTranslations");
  },
  get cancel() {
    return t("cancel");
  },
  chipLabel: (name: string) => t("chipLabel", { name }),
  get reciter() {
    return t("reciter");
  },
  listenSubtitle: (surah: string) => t("listenSubtitle", { surah }),
  get reciterSubtitle() {
    return t("reciterSubtitle");
  },
  get reciterWordTimedSubtitle() {
    return t("reciterWordTimedSubtitle");
  },
  get reciterUntimed() {
    return t("reciterUntimed");
  },
  get reciterTimedWords() {
    return t("reciterTimedWords");
  },
  get reciterTimedAyahs() {
    return t("reciterTimedAyahs");
  },
  get reciterStyleStandard() {
    return t("reciterStyleStandard");
  },
  get followRecitation() {
    return t("followRecitation");
  },
  get followRecitationHint() {
    return t("followRecitationHint");
  },
  get alQuranCloudRights() {
    return t("alQuranCloudRights");
  },
  get play() {
    return t("play");
  },
  get pause() {
    return t("pause");
  },
  currentlyOn: (surah: string, verse?: number, page?: number) =>
    !verse
      ? t("currentlyOn", { surah })
      : page
        ? t("currentlyOnVersePage", { surah, verse, page })
        : t("currentlyOnVerse", { surah, verse }),
  get repeatEachAyah() {
    return t("repeatEachAyah");
  },
  get repeatTheRange() {
    return t("repeatTheRange");
  },
  get translationAudio() {
    return t("translationAudio");
  },
  get translationAudioOff() {
    return t("translationAudioOff");
  },
  get translationAudioOn() {
    return t("translationAudioOn");
  },
  get translationAudioCredit() {
    return t("translationAudioCredit");
  },
  get autoAdvanceSurah() {
    return t("autoAdvanceSurah");
  },
  get autoAdvanceOff() {
    return t("autoAdvanceOff");
  },
  get autoAdvanceOn() {
    return t("autoAdvanceOn");
  },
  get sleepTimer() {
    return t("sleepTimer");
  },
  get sleepTimerOff() {
    return t("sleepTimerOff");
  },
  get sleepTimerEndSurah() {
    return t("sleepTimerEndSurah");
  },
  get speed() {
    return t("speed");
  },
  times: (n: number) => t("times", { n }),
  repeatOf: (rep: number, total: number) => t("repeatOf", { rep, total }),
  repeatRingLabel: (ayah: number, rep: number, total: number) =>
    t("repeatRingLabel", { ayah, rep, total }),
  get knownWord() {
    return t("knownWord");
  },
  get surahProgress() {
    return t("surahProgress");
  },
  get vocabCoverageCaption() {
    return t("vocabCoverageCaption");
  },
  vocabStatsLine: (mastered: number, learning: number, remaining: number) =>
    t("vocabStatsLine", { mastered, learning, remaining }),
  get customPractice() {
    return t("customPractice");
  },
  get quickPractice() {
    return t("quickPractice");
  },
  get wordsCardTitle() {
    return t("wordsCardTitle");
  },
  get wordPathTitle() {
    return t("wordPathTitle");
  },
  get wordPathSubtitle() {
    return t("wordPathSubtitle");
  },
  get wordPathReview() {
    return t("wordPathReview");
  },
  wordsCount: (n: number) => t("wordsCount", { n }),
  get practiceSectionLabel() {
    return t("practiceSectionLabel");
  },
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
  get wordsSortLabel() {
    return t("wordsSortLabel");
  },
  get wordsSortFrequency() {
    return t("wordsSortFrequency");
  },
  get wordsSortAlpha() {
    return t("wordsSortAlpha");
  },
  get wordsPosLabel() {
    return t("wordsPosLabel");
  },
  get wordsPosNouns() {
    return t("wordsPosNouns");
  },
  get wordsPosVerbs() {
    return t("wordsPosVerbs");
  },
  get wordsPosAdjectives() {
    return t("wordsPosAdjectives");
  },
  get wordsPosNames() {
    return t("wordsPosNames");
  },
  get wordDetailTitle() {
    return t("wordDetailTitle");
  },
  get wordNotFound() {
    return t("wordNotFound");
  },
  wordState: (state: string) => state,
  get audioQuestions() {
    return t("audioQuestions");
  },
  get reviewAndStrengthen() {
    return t("reviewAndStrengthen");
  },
  dueCount: (n: number) => t("dueCount", { n }),
  get wordsBySurah() {
    return t("wordsBySurah");
  },
  get memorizeSectionLabel() {
    return t("memorizeSectionLabel");
  },
  get memorizeRowSubtitle() {
    return t("memorizeRowSubtitle");
  },
  get nextUpLabel() {
    return t("nextUpLabel");
  },
  nextUpReview: (n: number) =>
    t("nextUpReview", { n, count: n > 999 ? "999+" : n }),
  get nextUpReviewCta() {
    return t("nextUpReviewCta");
  },
  get nextUpContinue() {
    return t("nextUpContinue");
  },
  get nextUpContinueCta() {
    return t("nextUpContinueCta");
  },
  quizScoreLine: (correct: number, total: number) =>
    t("quizScoreLine", { correct, total }),
  quizMasteredLine: (n: number) => t("quizMasteredLine", { n }),
  get quizDone() {
    return t("quizDone");
  },
  get quizPracticeAgain() {
    return t("quizPracticeAgain");
  },
  get quizNext() {
    return t("quizNext");
  },
  get quizCorrect() {
    return t("quizCorrect");
  },
  get quizIncorrect() {
    return t("quizIncorrect");
  },
  get quizPlay() {
    return t("quizPlay");
  },
  get quizNothing() {
    return t("quizNothing");
  },
  get quizTooFew() {
    return t("quizTooFew");
  },
  get wordsBySurahIntro() {
    return t("wordsBySurahIntro");
  },
  get recentReadingsLabel() {
    return t("recentReadingsLabel");
  },
  get customRangeLabel() {
    return t("customRangeLabel");
  },
  get startPractice() {
    return t("startPractice");
  },
  get practiceSurahLabel() {
    return t("practiceSurahLabel");
  },
  versesRange: (from: number, to: number) =>
    from === to
      ? t("versesRangeOne", { from })
      : t("versesRange", { from, to }),
  get practiceLengthTitle() {
    return t("practiceLengthTitle");
  },
  lengthOption: (n: number) => t("lengthOption", { n }),
  get allWordsTitle() {
    return t("allWordsTitle");
  },
  get searchWords() {
    return t("searchWords");
  },
  get filterAll() {
    return t("filterAll");
  },
  get filterNew() {
    return t("filterNew");
  },
  get filterLearning() {
    return t("filterLearning");
  },
  get filterMastered() {
    return t("filterMastered");
  },
  get filterWordsLabel() {
    return t("filterWordsLabel");
  },
  get quizSaveFailed() {
    return t("quizSaveFailed");
  },
  get grammarMixedTitle() {
    return t("grammarMixedTitle");
  },
  get grammarMixedBody() {
    return t("grammarMixedBody");
  },
  get grammarMixedNone() {
    return t("grammarMixedNone");
  },
  get grammarMixedNoneAction() {
    return t("grammarMixedNoneAction");
  },
  get grammarBeginner() {
    return t("grammarBeginner");
  },
  get grammarIntermediate() {
    return t("grammarIntermediate");
  },
  grammarMastered: (n: number, total: number) =>
    t("grammarMastered", { n, total }),
  get grammarNext() {
    return t("grammarNext");
  },
  get grammarPractise() {
    return t("grammarPractise");
  },
  get grammarHint() {
    return t("grammarHint");
  },
  get grammarCheck() {
    return t("grammarCheck");
  },
  get grammarTryAgain() {
    return t("grammarTryAgain");
  },
  get grammarNextQuestion() {
    return t("grammarNextQuestion");
  },
  grammarProgress: (i: number, n: number) => t("grammarProgress", { i, n }),
  grammarScore: (c: number, n: number) => t("grammarScore", { c, n }),
  get grammarRevisit() {
    return t("grammarRevisit");
  },
  grammarNewlyMastered: (topic: string, n: number) =>
    t("grammarNewlyMastered", { topic, n }),
  grammarTopicMastered: (topic: string) => t("grammarTopicMastered", { topic }),
  get grammarDone() {
    return t("grammarDone");
  },
  get grammarAgain() {
    return t("grammarAgain");
  },
  get grammarEmpty() {
    return t("grammarEmpty");
  },
  get grammarEmptyAction() {
    return t("grammarEmptyAction");
  },
  get grammarRuleTitle() {
    return t("grammarRuleTitle");
  },
  get grammarExamples() {
    return t("grammarExamples");
  },
  get grammarBuildAnswer() {
    return t("grammarBuildAnswer");
  },
  get grammarBuildPlaceholder() {
    return t("grammarBuildPlaceholder");
  },
  get grammarRootLabel() {
    return t("grammarRootLabel");
  },
  get grammarRight() {
    return t("grammarRight");
  },
  get grammarWrong() {
    return t("grammarWrong");
  },
  get grammarWrongNudge() {
    return t("grammarWrongNudge");
  },
  get grammarRevealed() {
    return t("grammarRevealed");
  },
  get grammarLoadError() {
    return t("grammarLoadError");
  },
  get grammarRetry() {
    return t("grammarRetry");
  },
  get grammarSavedOffline() {
    return t("grammarSavedOffline");
  },
  grammarWordChip: (i: number, n: number, word: string) =>
    t("grammarWordChip", { i, n, word }),
  grammarWordChipUsed: (i: number, n: number, word: string) =>
    t("grammarWordChipUsed", { i, n, word }),
  grammarOptionChip: (i: number, n: number, text: string) =>
    t("grammarOptionChip", { i, n, text }),
  get grammarNoLearner() {
    return t("grammarNoLearner");
  },
  grammarUnsaved: (n: number) => t("grammarUnsaved", { n }),
  get grammarLoading() {
    return t("grammarLoading");
  },
  get grammarCompleteBadge() {
    return t("grammarCompleteBadge");
  },
  get grammarAnswerRight() {
    return t("grammarAnswerRight");
  },
  get grammarAnswerWrong() {
    return t("grammarAnswerWrong");
  },
  get grammarTopicMissing() {
    return t("grammarTopicMissing");
  },
  get quizRetry() {
    return t("quizRetry");
  },
  get quranLockTitle() {
    return t("quranLockTitle");
  },
  get quranLockUnsupported() {
    return t("quranLockUnsupported");
  },
  get quranLockIntro() {
    return t("quranLockIntro");
  },
  get quranLockDisclosureTitle() {
    return t("quranLockDisclosureTitle");
  },
  get quranLockDisclosure() {
    return list("quranLockDisclosure", 5);
  },
  get quranLockConfirm() {
    return t("quranLockConfirm");
  },
  get quranLockPinNeeded() {
    return t("quranLockPinNeeded");
  },
  get quranLockGoalNeeded() {
    return t("quranLockGoalNeeded");
  },
  get quranLockNoConsent() {
    return t("quranLockNoConsent");
  },
  get quranLockGeneric() {
    return t("quranLockGeneric");
  },
  get quranLockRowValue() {
    return t("quranLockRowValue");
  },
  get quranLockSetGoal() {
    return t("quranLockSetGoal");
  },
  get quranLockParentPinNeeded() {
    return t("quranLockParentPinNeeded");
  },
  get quranLockParentDisclosure() {
    return list("quranLockParentDisclosure", 5);
  },
  get quranLockParentNoConsent() {
    return t("quranLockParentNoConsent");
  },
  get quranLockStale() {
    return t("quranLockStale");
  },
  get quranLockMoves() {
    return t("quranLockMoves");
  },
  get quranLockAddOnChild() {
    return t("quranLockAddOnChild");
  },
  get quranLockEmailAlerts() {
    return t("quranLockEmailAlerts");
  },
  get quranLockTamper() {
    return {
      usage_access_revoked: t("quranLockTamper.usage_access_revoked"),
      overlay_revoked: t("quranLockTamper.overlay_revoked"),
      service_stopped: t("quranLockTamper.service_stopped"),
    };
  },
});
