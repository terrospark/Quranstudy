import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import type { Chapter, HifzProfile } from "../../../api/types";
import type { MonthGrid } from "../hijriMonth";
import { beadOf, MonthBeads } from "../MonthBeads";
import { freshness, SurahTabs } from "../SurahTabs";
import { TargetThread } from "../TargetThread";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const mockTarget = jest.fn();
jest.mock("../../../api/hifz", () => ({
  ...jest.requireActual("../../../api/hifz"),
  useTarget: () => mockTarget(),
}));
jest.mock("../../../api/queries", () => ({
  ...jest.requireActual("../../../api/queries"),
  useChapters: () => ({ data: [] }),
}));

const mockHijri = jest.fn((d: string): string | null => `Rajab 1447 (${d})`);
jest.mock("../hijriMonth", () => ({
  ...jest.requireActual("../hijriMonth"),
  hijriMonthLabel: (d: string) => mockHijri(d),
}));

const push = router.push as jest.Mock;
beforeEach(() => {
  push.mockClear();
  mockHijri.mockImplementation((d: string) => `Rajab 1447 (${d})`);
});

const allText = () => JSON.stringify(screen.toJSON());
const noPercentText = () => expect(screen.queryByText(/%/)).toBeNull();

const chapter = (
  id: number,
  nameSimple: string,
  versesCount: number,
): Chapter => ({
  id,
  nameSimple,
  nameArabic: `ar${id}`,
  translatedName: nameSimple,
  versesCount,
  revelationPlace: "makkah",
  firstPage: 1,
  bismillahPre: true,
});
const list = [
  chapter(1, "Al-Fatihah", 7),
  chapter(67, "Al-Mulk", 30),
  chapter(112, "Al-Ikhlas", 4),
  chapter(114, "An-Nas", 6),
];

const TODAY = "2026-12-05";

describe("MonthBeads", () => {
  const grid: MonthGrid = {
    title: "Jumada II 1448",
    hijri: true,
    from: "2026-11-22",
    to: "2026-12-21",
    leading: 3,
    days: Array.from({ length: 30 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 10, 22 + i, 12)).toISOString().slice(0, 10),
      label: i + 1,
    })),
  };

  it("strings one bead per day and counts days with practice", async () => {
    await render(
      <MonthBeads
        grid={grid}
        days={{ "2026-11-22": 3, "2026-11-23": 12, "2026-12-01": 0 }}
        today={TODAY}
      />,
    );
    for (const d of grid.days)
      expect(screen.getByTestId(`bead-${d.date}`)).toBeTruthy();
    expect(allText()).toContain("2 days with practice");
    expect(allText()).toContain("Jumada II 1448");
    expect(screen.queryByTestId("calendar-empty")).toBeNull();
    noPercentText();
  });

  it("draws each bead by how much practice the day had", () => {
    expect(beadOf("2026-11-22", 3, TODAY)).toBe("little");
    expect(beadOf("2026-11-23", 12, TODAY)).toBe("full");
    expect(beadOf("2026-11-24", undefined, TODAY)).toBe("none");
    expect(beadOf("2026-11-25", 0, TODAY)).toBe("none");
    expect(beadOf("2026-12-06", 5, TODAY)).toBe("ahead");
  });
});

describe("freshness", () => {
  it("is full today and faint when never revised or two weeks on", () => {
    expect(freshness(TODAY, TODAY)).toBe(1);
    expect(freshness(null, TODAY)).toBe(0.12);
    expect(freshness("2026-11-01", TODAY)).toBe(0.12);
    expect(freshness("2026-11-28", TODAY)).toBeCloseTo(0.5);
    expect(freshness("garbage", TODAY)).toBe(0.12);
  });
});

describe("SurahTabs", () => {
  const chapters: HifzProfile["chapters"] = [
    {
      chapter: 114,
      strength: "firm",
      memorized: 6,
      learning: 0,
      lastReviewedAt: TODAY,
    },
    {
      chapter: 112,
      strength: "revise",
      memorized: 4,
      learning: 0,
      lastReviewedAt: "2026-11-10",
    },
    {
      chapter: 67,
      strength: null,
      memorized: 0,
      learning: 9,
      lastReviewedAt: null,
    },
  ];

  it("links fading surahs and sends them to review", async () => {
    await render(<SurahTabs chapters={chapters} list={list} today={TODAY} />);
    await fireEvent.press(screen.getByTestId("tab-fading"));
    await fireEvent.press(screen.getByTestId("surah-112"));
    expect(push).toHaveBeenCalledWith("/memorize/surah/112");
    await fireEvent.press(screen.getByTestId("revise-now"));
    expect(push).toHaveBeenCalledWith("/review");
  });

  it("shows 40 rows then Show all", async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({
      chapter: i + 1,
      strength: "firm" as const,
      memorized: 3,
      learning: 0,
      lastReviewedAt: TODAY,
    }));
    await render(<SurahTabs chapters={many} list={list} today={TODAY} />);
    expect(screen.getAllByTestId(/^surah-/)).toHaveLength(40);
    await fireEvent.press(screen.getByTestId("show-all"));
    expect(screen.getAllByTestId(/^surah-/)).toHaveLength(60);
    expect(allText()).not.toMatch(/NaN|Infinity/);
  });
});

describe("TargetThread", () => {
  it("shows the target as a line and opens the target sheet", async () => {
    mockTarget.mockReturnValue({
      data: {
        target: {
          scope: "juz",
          juz: 29,
          fromChapter: null,
          toChapter: null,
          weeklyPace: 20,
        },
        progress: {
          total: 431,
          memorized: 18,
          thisWeek: 3,
          paceStatus: "on_pace",
        },
      },
      error: null,
    });
    await render(<TargetThread learnerId="L1" />);
    expect(allText()).toContain("Juz 29");
    expect(allText()).toContain("18 of 431 ayat");
    await fireEvent.press(screen.getByTestId("target-thread"));
    expect(push).toHaveBeenCalledWith({
      pathname: "/memorize/target",
      params: { id: "L1" },
    });
    expect(allText()).not.toMatch(/NaN|Infinity/);
    noPercentText();
  });

  it("invites a target when there is none", async () => {
    mockTarget.mockReturnValue({
      data: { target: null, progress: null },
      error: null,
    });
    await render(<TargetThread learnerId="L1" />);
    expect(allText()).toContain("Set a memorization target");
    await fireEvent.press(screen.getByTestId("target-set"));
    expect(push).toHaveBeenCalledWith({
      pathname: "/memorize/target",
      params: { id: "L1" },
    });
  });
});

describe("empty profile", () => {
  it("every section has something kind to say", async () => {
    mockTarget.mockReturnValue({
      data: { target: null, progress: null },
      error: null,
    });
    await render(
      <>
        <TargetThread learnerId="L1" />
        <SurahTabs chapters={[]} list={list} today={TODAY} />
        <MonthBeads
          grid={{
            title: "Jumada II 1448",
            hijri: true,
            from: TODAY,
            to: TODAY,
            leading: 0,
            days: [{ date: TODAY, label: 1 }],
          }}
          days={{}}
          today={TODAY}
        />
      </>,
    );
    expect(screen.getByTestId("target-set")).toBeTruthy();
    expect(screen.getByTestId("surahs-empty")).toBeTruthy();
    expect(screen.getByTestId("calendar-empty")).toBeTruthy();
    expect(allText()).not.toMatch(/NaN|Infinity/);
  });
});
