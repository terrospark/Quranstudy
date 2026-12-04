import {
  addDays,
  planDates,
  splitIntoPortions,
  todaysPortion,
  weekdayOf,
  type Weekday,
  type WeekdayPlan,
} from "../weekdayPlan";

const plan: WeekdayPlan = {
  chapter: 2,
  from: 1,
  to: 20,
  weekdays: [1, 3], // Monday, Wednesday
  perDay: 3,
  startOn: "2026-12-01",
  method: "threeByThree",
};

it("splits 1–20 by 3 into 7 portions, last of 2", () => {
  const portions = splitIntoPortions(plan);
  expect(portions).toHaveLength(7);
  expect(portions[0]).toEqual({ index: 0, verseKeys: ["2:1", "2:2", "2:3"] });
  expect(portions[6]).toEqual({ index: 6, verseKeys: ["2:19", "2:20"] });
});

it("clamps perDay to at least 1", () => {
  expect(splitIntoPortions({ ...plan, perDay: 0 })).toHaveLength(20);
});

it("never makes a portion larger than the method's size, whatever perDay says", () => {
  const sizes = (method: WeekdayPlan["method"]) =>
    splitIntoPortions({ ...plan, perDay: 10, method }).map((p) => p.verseKeys.length);
  expect(sizes("counter")).toEqual(Array(20).fill(1));
  expect(sizes("threeByThree")).toEqual([3, 3, 3, 3, 3, 3, 2]);
  expect(sizes("kuttab")).toEqual([5, 5, 5, 5]);
  expect(splitIntoPortions({ ...plan, perDay: 99, method: "kuttab" })).toHaveLength(4);
  // A smaller perDay still wins.
  expect(splitIntoPortions({ ...plan, perDay: 2, method: "kuttab" })[0].verseKeys).toHaveLength(2);
});

it("gives no portions for an empty or reversed range", () => {
  expect(splitIntoPortions({ ...plan, from: 5, to: 4 })).toEqual([]);
});

it("planDates picks only chosen weekdays across a month and a year end (2026-12-29 → 2027-01-05)", () => {
  // 2026-12-29 is a Tuesday.
  expect(planDates([1, 3, 5], "2026-12-29", 5)).toEqual([
    "2026-12-30",
    "2027-01-01",
    "2027-01-04",
    "2027-01-06",
    "2027-01-08",
  ]);
  expect(planDates([2], "2026-12-29", 2)).toEqual(["2026-12-29", "2027-01-05"]);
});

it("empty weekdays gives no dates and does not loop", () => {
  expect(planDates([], "2026-12-04", 5)).toEqual([]);
});

it("bad saved data (no valid weekday, malformed date) gives no dates and does not loop", () => {
  expect(planDates([7 as Weekday], "2026-12-04", 3)).toEqual([]);
  expect(planDates([1], "garbage", 3)).toEqual([]);
});

it('weekdayOf("2026-12-04") is 5', () => {
  expect(weekdayOf("2026-12-04")).toBe(5);
  expect(weekdayOf("2026-12-06")).toBe(0);
});

it("addDays does calendar arithmetic across month, year and leap days", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
});

describe("todaysPortion", () => {
  it("on a plan day is the first unfinished one", () => {
    // 2026-12-02 is a Wednesday.
    const r = todaysPortion(plan, new Set([0]), "2026-12-02");
    expect(r.portion?.index).toBe(1);
    expect(r.left).toBe(6);
  });

  it("on a non-plan day it returns the next plan date", () => {
    // 2026-12-04 is a Friday; next plan day is Monday 2026-12-07.
    const r = todaysPortion(plan, new Set(), "2026-12-04");
    expect(r.portion).toBeNull();
    expect(r.nextOn).toBe("2026-12-07");
    expect(r.left).toBe(7);
  });

  it("a missed day rolls forward", () => {
    // Monday 12-07 was missed; Wednesday 12-09 still offers portion 0.
    const r = todaysPortion(plan, new Set(), "2026-12-09");
    expect(r.portion?.index).toBe(0);
  });

  it("all finished gives left 0", () => {
    const all = new Set([0, 1, 2, 3, 4, 5, 6]);
    const r = todaysPortion(plan, all, "2026-12-02");
    expect(r).toEqual({ portion: null, nextOn: null, left: 0 });
  });

  it("before the start date the first plan day on or after it is next", () => {
    const r = todaysPortion(
      { ...plan, startOn: "2026-12-14" },
      new Set(),
      "2026-12-09",
    );
    expect(r.portion).toBeNull();
    expect(r.nextOn).toBe("2026-12-14");
  });

  it("with no weekdays there is never a portion or next date", () => {
    const r = todaysPortion({ ...plan, weekdays: [] }, new Set(), "2026-12-02");
    expect(r).toEqual({ portion: null, nextOn: null, left: 7 });
  });

  it("returns without hanging on a corrupt startOn or weekdays", () => {
    expect(
      todaysPortion({ ...plan, startOn: "garbage" }, new Set(), "2026-12-02"),
    ).toEqual({
      portion: null,
      nextOn: null,
      left: 7,
    });
    expect(
      todaysPortion(
        { ...plan, weekdays: [7 as Weekday] },
        new Set(),
        "2026-12-02",
      ).portion,
    ).toBeNull();
  });
});
