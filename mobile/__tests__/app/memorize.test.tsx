import { fireEvent, render, screen } from "@testing-library/react-native";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Memorize from "../../app/(tabs)/memorize";
import SurahPage from "../../app/memorize/surah/[id]";
import MemorizeIndex from "../../app/memorize/index";
import HifzRoute from "../../app/hifz";
import { HifzProfileScreen } from "../../src/screens/practice/HifzProfileScreen";
import {
  useHifz,
  useHifzDue,
  useHifzProfile,
  useSetAyahStatus,
  useTarget,
  type AyahProgress,
  type TargetState,
} from "../../src/api/hifz";
import {
  useActiveLearnerId,
  useChapters,
  useHifzSummary,
  useJuzs,
  useMe,
} from "../../src/api/queries";
import { useVocabSummary } from "../../src/api/vocab";
import type {
  Chapter,
  HifzProfile,
  HifzSummary,
  Me,
} from "../../src/api/types";
import { copy } from "../../src/copy";
import { memPlanText as plan } from "../../src/features/memorize/memPlanText";
import { inMvp } from "../../src/features/mvp";
import {
  useRecitePassage,
  type RecitePassage,
} from "../../src/features/recite/useRecitePassage";
import {
  useReciteSession,
  type ReciteView,
} from "../../src/features/recite/useReciteSession";
import { useAuth } from "../../src/state/auth";
import { useInterfaceLanguage } from "../../src/i18n/store";

let mockSwiftUI = false;
jest.mock("../../src/ui/swift/available", () => ({
  swiftUIScreens: () => mockSwiftUI,
}));
jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(),
  useIsFocused: jest.fn(() => true),
}));
jest.mock("../../src/api/queries", () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useHifzSummary: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
}));
jest.mock("../../src/api/hifz", () => ({
  ...jest.requireActual("../../src/api/hifz"),
  useHifz: jest.fn(),
  useHifzDue: jest.fn(),
  useHifzProfile: jest.fn(),
  useSetAyahStatus: jest.fn(),
  useTarget: jest.fn(),
}));
jest.mock("../../src/api/vocab", () => ({
  ...jest.requireActual("../../src/api/vocab"),
  useVocabSummary: jest.fn(),
}));
jest.mock("../../src/api/quranLessons", () => ({
  useQuranLessons: jest.fn(() => ({
    data: { stages: [], lessons: [] },
    isLoading: false,
    error: null,
  })),
  useQuranLessonProgress: jest.fn(() => ({
    data: { completedIds: [] },
    isLoading: false,
    error: null,
  })),
  useUnlockedAyahs: jest.fn(() => ({
    data: { unlockedAyahs: [], surahComprehension: [] },
    isLoading: false,
    error: null,
  })),
}));
jest.mock("../../src/api/supabase", () => ({}));
jest.mock("../../src/features/recite/useRecitePassage", () => ({
  useRecitePassage: jest.fn(),
}));
jest.mock("../../src/features/recite/useReciteSession", () => ({
  useReciteSession: jest.fn(),
}));
jest.mock("../../src/features/mvp", () => ({ inMvp: jest.fn() }));
jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const query = <T,>(over: Partial<{ data: T; error: Error | null }> = {}) => ({
  data: undefined,
  isLoading: false,
  error: null,
  refetch: jest.fn().mockResolvedValue(undefined),
  ...over,
});

const me: Me = {
  account: { id: "a1", role: "learner", displayName: "Aisha" },
  learners: [
    {
      id: "l1",
      kind: "self",
      displayName: "Aisha",
      ageBand: "18_plus",
      level: "reads_fluently",
      goal: "memorize",
      childMode: false,
      avatarKey: null,
    },
  ],
  consent: "none",
  email: null,
};

const mulk: Chapter = {
  id: 67,
  nameSimple: "Al-Mulk",
  nameArabic: "الملك",
  translatedName: "The Sovereignty",
  versesCount: 30,
  revelationPlace: "makkah",
  firstPage: 562,
  bismillahPre: true,
};

const summary: HifzSummary = {
  memorized: 12,
  learning: 4,
  chapters: {
    67: { key: 67, learning: 4, memorized: 12, lastReviewedAt: null },
  },
  juzs: {},
};
const dueItem = (verseKey: string): AyahProgress => ({
  verseKey,
  chapter: 67,
  juz: 29,
  status: "memorized",
  nextReviewOn: "2026-11-09",
});
const target: TargetState = {
  target: {
    scope: "juz",
    juz: 30,
    fromChapter: null,
    toChapter: null,
    weeklyPace: 10,
  },
  progress: { total: 564, memorized: 3, thisWeek: 10, paceStatus: "on_pace" },
};

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const inSafeArea = (ui: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame, insets }}>{ui}</SafeAreaProvider>
);

const passage: RecitePassage = {
  chapter: 1,
  surahName: "Al-Fatihah",
  from: 1,
  to: 1,
  ayat: [
    {
      verseKey: "1:1",
      number: 1,
      words: [{ text: "بِسْمِ", key: "1:1:1", audioUrl: null }],
    },
  ],
};
const reciteView: ReciteView = {
  support: "ready",
  listening: false,
  words: [{ key: "1:1:1", text: "بِسْمِ", ayah: 1, state: "current", slipped: false, paused: false, corrected: false }],
  said: 0,
  total: 1,
  helped: 0,
  slips: 0,
  complete: false,
  stopNote: null,
  tries: 0,
  toggle: jest.fn(),
  peek: jest.fn(),
  restart: jest.fn(),
};

beforeEach(() => {
  (useIsFocused as jest.Mock).mockReturnValue(true);
  jest.clearAllMocks();
  useAuth.setState({ state: "in" });
  (inMvp as jest.Mock).mockImplementation(() => true);
  (useRecitePassage as jest.Mock).mockReturnValue({
    status: "ready",
    passage,
    retry: jest.fn(),
  });
  (useReciteSession as jest.Mock).mockReturnValue(reciteView);
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue("l1");
  (useChapters as jest.Mock).mockReturnValue(query({ data: [mulk] }));
  (useJuzs as jest.Mock).mockReturnValue(
    query({ data: [{ number: 29, verseMapping: { 67: "1-30" } }] }),
  );
  (useHifzSummary as jest.Mock).mockReturnValue(query({ data: summary }));
  (useHifzDue as jest.Mock).mockReturnValue(
    query({ data: [dueItem("67:1"), dueItem("67:2")] }),
  );
  (useTarget as jest.Mock).mockReturnValue(query({ data: target }));
  (useHifz as jest.Mock).mockReturnValue(query({ data: [] }));
  (useSetAyahStatus as jest.Mock).mockReturnValue({ mutate: jest.fn() });
  (useVocabSummary as jest.Mock).mockReturnValue(
    query({
      data: {
        mastered: 47,
        learning: 10,
        remaining: 943,
        total: 1000,
        due: 3,
        coverage: { mastered: 0.4, learning: 0.2 },
      },
    }),
  );
});

describe("Memorize tab", () => {
  it("still shows a guest the guest screen", async () => {
    useAuth.setState({ state: "out" });
    await render(inSafeArea(<Memorize />));
    expect(screen.queryByTestId("recite-card")).toBeNull();
    expect(useReciteSession).not.toHaveBeenCalled();
    expect(screen.getByRole("header", { name: copy.tabMemorize })).toBeTruthy();
  });
});

describe("Your memorizing", () => {
  const open = () => render(inSafeArea(<HifzProfileScreen />));
  const allText = () => JSON.stringify(screen.toJSON());
  const juz30 = (memorized: number) => ({
    key: 30,
    learning: 0,
    memorized,
    lastReviewedAt: null,
  });
  const inProgress: HifzSummary = {
    memorized: 612,
    learning: 4,
    chapters: {
      67: { key: 67, learning: 4, memorized: 12, lastReviewedAt: null },
    },
    juzs: { 30: juz30(564) },
  };
  const profile = (over: Partial<HifzProfile> = {}): HifzProfile => ({
    since: "2026-02-09",
    daysTotal: 41,
    days: {},
    chapters: Array.from({ length: 39 }, (_, i) => ({
      chapter: 76 + i,
      strength: "firm" as const,
      memorized: 3,
      learning: 0,
      lastReviewedAt: null,
    })),
    milestones: [],
    ...over,
  });

  beforeEach(() => {
    (useHifzSummary as jest.Mock).mockReturnValue(query({ data: inProgress }));
    (useHifzProfile as jest.Mock).mockReturnValue(query({ data: profile() }));
  });

  it("shows the target, the Memorized and Learning tiles, the ayah grid and the sky", async () => {
    await open();
    expect(screen.getByRole("header", { name: plan.memPlanTitle })).toBeTruthy();
    expect(
      screen.getByLabelText(copy.tileAyat(copy.journeyMemorized, 612)),
    ).toBeTruthy();
    expect(
      screen.getByLabelText(copy.tileAyat(copy.journeyLearning, 4)),
    ).toBeTruthy();
    expect(screen.getByTestId("ayah-grid")).toBeTruthy();
    expect(screen.getByText(plan.skyCaption)).toBeTruthy();
  });

  it("shows the learner, their juz and their surahs", async () => {
    await open();
    expect(allText()).toContain("Aisha");
    expect(allText()).toContain("1 of 30 juz");
    expect(screen.getAllByTestId(/^day-/).length).toBeGreaterThan(27);
    expect(allText()).toContain("Memorized · 39");
  });

  it("opens the grid on the target's first surah", async () => {
    // Juz 30 starts at An-Naba (78), 40 ayat.
    await open();
    expect(screen.getAllByTestId(/^ayah-cell-/)).toHaveLength(40);
    // The grid's heading (the restored surah list may name it too).
    expect(screen.getAllByText(copy.surahNumber(78)).length).toBeGreaterThan(0);
  });

  it.each([
    ["/hifz", HifzRoute],
    ["/memorize", MemorizeIndex],
  ])("opens the profile at %s on iOS too", async (_route, Route) => {
    mockSwiftUI = true;
    try {
      await render(inSafeArea(<Route />));
      expect(screen.getByTestId("hifz-profile")).toBeTruthy();
    } finally {
      mockSwiftUI = false;
    }
  });

  it("greets a new learner without NaN", async () => {
    (useHifzSummary as jest.Mock).mockReturnValue(
      query({ data: { memorized: 0, learning: 0, chapters: {}, juzs: {} } }),
    );
    (useHifzProfile as jest.Mock).mockReturnValue(
      query({ data: profile({ since: null, daysTotal: 0, chapters: [] }) }),
    );
    (useTarget as jest.Mock).mockReturnValue(
      query({ data: { target: null, progress: null } }),
    );
    await open();
    expect(allText()).not.toMatch(/NaN|Infinity/);
    // No target: the grid opens on Al-Fatihah (no chapter list entry, so 7 cells from the index).
    expect(screen.getAllByTestId(/^ayah-cell-/)).toHaveLength(7);
    expect(screen.getByTestId("surahs-empty")).toBeTruthy();
    expect(screen.getByTestId("strength-empty")).toBeTruthy();
  });

  it("shows an error with retry when the profiles fail", async () => {
    (useMe as jest.Mock).mockReturnValue(query({ error: new Error("boom") }));
    await open();
    expect(screen.getByText(copy.retry)).toBeTruthy();
  });

  it("asks for a profile when there is no learner", async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await open();
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
    expect(screen.queryByTestId("juz-1")).toBeNull();
  });

  it("opens the profile editor", async () => {
    await open();
    await fireEvent.press(screen.getByTestId("profile-edit"));
    expect(router.push).toHaveBeenCalledWith("/account/profile");
  });

  it("opens the target form from the target card", async () => {
    await open();
    // Only the target card changes the target; the old target path is hidden.
    const change = screen.getAllByRole("button", {
      name: new RegExp(`^${copy.profileTargetChange}`),
    });
    expect(change).toHaveLength(1);
    await fireEvent.press(change[0]!);
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/memorize/target",
      params: { id: "l1" },
    });
  });

  it("goes back, and falls to the Memorize tab when nothing is behind it", async () => {
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await open();
    await fireEvent.press(
      screen.getByRole("button", { name: plan.backToMemorize }),
    );
    expect(router.replace).toHaveBeenCalledWith("/memorize");
  });

  it("lists 40 surahs before Show all", async () => {
    const all = Array.from({ length: 114 }, (_, i) => ({
      chapter: i + 1,
      strength: "firm" as const,
      memorized: 1,
      learning: 0,
      lastReviewedAt: null,
    }));
    (useHifzProfile as jest.Mock).mockReturnValue(
      query({ data: profile({ chapters: all }) }),
    );
    await open();
    expect(screen.getAllByTestId(/^surah-/)).toHaveLength(40);
    expect(screen.getByTestId("show-all")).toBeTruthy();
  });
});

describe("Surah page", () => {
  it("shows the surah grid", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "67" });
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText("Al-Mulk")).toBeTruthy();
    expect(
      screen.getByLabelText(copy.ayahCell(30, copy.hifzStatus("new"))),
    ).toBeTruthy();
  });

  it("shows its own error when the hifz list fails", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "67" });
    const h = query({ error: new Error("Hifz unavailable") });
    (useHifz as jest.Mock).mockReturnValue(h);
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText("Al-Mulk")).toBeTruthy();
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(h.refetch).toHaveBeenCalled();
  });

  it("shows an error with retry when the profiles fail", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "67" });
    const m = query({ error: new Error("Offline") });
    (useMe as jest.Mock).mockReturnValue(m);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    (useHifz as jest.Mock).mockReturnValue(query());
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText("Offline")).toBeTruthy();
    expect(screen.queryAllByLabelText(copy.grammarLoading)).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it("explains the grid and closes with Done", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "67" });
    (router.canGoBack as jest.Mock).mockReturnValue(true);
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText(copy.ayahGridHint)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: copy.done }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("shows the surah number and a named loading state until the surah list arrives", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "67" });
    (useChapters as jest.Mock).mockReturnValue(query());
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText(copy.surahNumber(67))).toBeTruthy();
    expect(screen.getByLabelText(copy.grammarLoading)).toBeTruthy();
  });

  it("has no English left in Hausa", async () => {
    useInterfaceLanguage.setState({ account: "ha" });
    try {
      (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "67" });
      await render(inSafeArea(<SurahPage />));
      expect(screen.queryByText(/Tap an ayah|Done|Loading/)).toBeNull();
      expect(screen.queryByLabelText(/^Ayah \d|Loading/)).toBeNull();
      expect(
        screen.getByLabelText(copy.ayahCell(30, copy.hifzStatus("new"))).props
          .accessibilityHint,
      ).not.toMatch(/Marks it/);
    } finally {
      useInterfaceLanguage.setState({ account: null });
    }
  });

  it("leaves for the Memorize tab on an invalid surah", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "115" });
    await render(inSafeArea(<SurahPage />));
    expect(router.replace).toHaveBeenCalledWith("/memorize");
  });
});
