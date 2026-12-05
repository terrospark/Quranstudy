import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import type { Chapter, HifzProfile } from "../../../api/types";
import type { MonthGrid } from "../hijriMonth";
import { MonthCalendar } from "../MonthCalendar";
import { Milestones } from "../Milestones";
import { StrengthBands } from "../StrengthBands";
import { freshness, SurahTabs } from "../SurahTabs";
import { TargetPath } from "../TargetPath";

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
const names = Object.fromEntries(list.map((c) => [c.id, c.nameSimple]));

const TODAY = "2026-12-05";

describe("Milestones", () => {
  const items: HifzProfile["milestones"] = [
    { key: "first_surah", earnedAt: "2026-02-09", have: 1, need: 1 },
    { key: "al_fatihah", earnedAt: "2026-03-01", have: 7, need: 7 },
    { key: "ayat_100", earnedAt: null, have: 40, need: 100 },
    { key: "al_mulk", earnedAt: null, have: 9, need: 30 },
  ];

  it("dates earned milestones by Hijri month and marks the next one", async () => {
    await render(<Milestones items={items} />);
    expect(allText()).toContain("Rajab 1447 (2026-02-09)");
    expect(screen.getByTestId("milestone-next")).toBeTruthy();
    expect(allText()).toContain("40 of 100 ayat");
    expect(allText()).toContain("2 of 4");
    noPercentText();
  });

  it("leaves the date out when the device has no Hijri calendar", async () => {
    mockHijri.mockReturnValue(null);
    await render(<Milestones items={items} />);
    expect(allText()).not.toContain("Rajab");
    expect(allText()).toContain("Al-Fatihah");
  });

  it("shows the next milestone as ayat counted", async () => {
    await render(<Milestones items={items.slice(0, 2).concat(items[3]!)} />);
    expect(allText()).toContain("9 of 30 ayat");
  });
});

describe("MonthCalendar", () => {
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

  it("draws one cell per day, marks today and counts days with practice", async () => {
    await render(
      <MonthCalendar
        grid={grid}
        days={{ "2026-11-22": 3, "2026-11-23": 12, "2026-12-01": 0 }}
        today={TODAY}
      />,
    );
    for (const d of grid.days)
      expect(screen.getByTestId(`day-${d.date}`)).toBeTruthy();
    expect(
      screen.getByTestId(`day-${TODAY}`).props.accessibilityState,
    ).toMatchObject({ selected: true });
    expect(allText()).toContain("2 days with practice");
    expect(allText()).toContain("Jumada II 1448".toLocaleUpperCase());
  });

  it("names each day by how much practice it had", async () => {
    await render(
      <MonthCalendar
        grid={grid}
        days={{ "2026-11-22": 3, "2026-11-23": 12 }}
        today={TODAY}
      />,
    );
    expect(
      screen.getByTestId("day-2026-11-22").props.accessibilityLabel,
    ).toContain("A little");
    expect(
      screen.getByTestId("day-2026-11-23").props.accessibilityLabel,
    ).toContain("A full session");
    expect(
      screen.getByTestId("day-2026-11-24").props.accessibilityLabel,
    ).toContain("No practice");
  });
});

describe("StrengthBands", () => {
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
      strength: "steady",
      memorized: 4,
      learning: 0,
      lastReviewedAt: TODAY,
    },
    ...Array.from({ length: 8 }, (_, i) => ({
      chapter: 100 + i,
      strength: "revise" as const,
      memorized: 5,
      learning: 0,
      lastReviewedAt: null,
    })),
    {
      chapter: 67,
      strength: null,
      memorized: 0,
      learning: 9,
      lastReviewedAt: null,
    },
  ];

  it("counts each band and names at most six surahs to revise", async () => {
    await render(
      <StrengthBands
        chapters={chapters}
        names={{ ...names, 100: "Al-Adiyat", 101: "Al-Qariah" }}
      />,
    );
    expect(screen.getByTestId("band-firm").props.accessibilityLabel).toContain(
      "1 surah",
    );
    expect(
      screen.getByTestId("band-steady").props.accessibilityLabel,
    ).toContain("1 surah");
    expect(
      screen.getByTestId("band-revise").props.accessibilityLabel,
    ).toContain("8 surahs");
    expect(screen.getAllByTestId("revise-chip")).toHaveLength(6);
    expect(allText()).toContain("Al-Adiyat");
    expect(allText()).toContain("+2");
    noPercentText();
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

describe("TargetPath", () => {
  it("opens the plan from Change", async () => {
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
    await render(<TargetPath learnerId="L1" />);
    await fireEvent.press(screen.getByTestId("target-change"));
    expect(push).toHaveBeenCalledWith("/memorize/plan");
    expect(allText()).not.toMatch(/NaN|Infinity/);
    noPercentText();
  });

  it("invites a target when there is none", async () => {
    mockTarget.mockReturnValue({
      data: { target: null, progress: null },
      error: null,
    });
    await render(<TargetPath learnerId="L1" />);
    expect(allText()).toContain("Set a memorization target");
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
        <StrengthBands chapters={[]} names={{}} />
        <SurahTabs chapters={[]} list={list} today={TODAY} />
        <MonthCalendar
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
    expect(screen.getByTestId("strength-empty")).toBeTruthy();
    expect(screen.getByTestId("surahs-empty")).toBeTruthy();
    expect(screen.getByTestId("calendar-empty")).toBeTruthy();
    expect(allText()).not.toMatch(/NaN|Infinity/);
  });
});
