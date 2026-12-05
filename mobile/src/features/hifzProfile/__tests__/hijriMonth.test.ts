import { hijriMonthLabel, monthGrid } from "../hijriMonth";

const RealDTF = Intl.DateTimeFormat;

/** Simulates a device whose Intl returns NaN for the Umm al-Qura calendar. */
function breakHijri() {
  jest.spyOn(Intl, "DateTimeFormat").mockImplementation(((
    locale?: string,
    options?: Intl.DateTimeFormatOptions,
  ) => {
    const real = new RealDTF(locale, options);
    if (!String(locale).includes("islamic")) return real;
    return {
      ...real,
      format: () => "NaN",
      formatToParts: () => [
        { type: "day", value: "NaN" },
        { type: "literal", value: " " },
        { type: "month", value: "NaN" },
        { type: "literal", value: " " },
        { type: "year", value: "NaN" },
      ],
    } as unknown as Intl.DateTimeFormat;
  }) as unknown as typeof Intl.DateTimeFormat);
}

afterEach(() => jest.restoreAllMocks());

const nextDay = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

describe("monthGrid", () => {
  it("lays out the current Hijri month", () => {
    const g = monthGrid(new Date("2026-12-05T12:00:00Z"));
    expect(g.hijri).toBe(true);
    expect(g.title).toMatch(/1448$/);
    expect([29, 30]).toContain(g.days.length);
    expect(g.days.map((d) => d.label)).toEqual(g.days.map((_, i) => i + 1));
    g.days
      .slice(1)
      .forEach((d, i) => expect(d.date).toBe(nextDay(g.days[i]!.date)));
    expect(g.from).toBe(g.days[0]!.date);
    expect(g.to).toBe(g.days[g.days.length - 1]!.date);
    expect(g.days.map((d) => d.date)).toContain("2026-12-05");
    // Saturday is the first column.
    const weekday = new Date(`${g.from}T12:00:00Z`).getUTCDay();
    expect(g.leading).toBe((weekday + 1) % 7);
  });

  it("falls back to the Gregorian month when Intl gives NaN", () => {
    breakHijri();
    const g = monthGrid(new Date("2026-12-05T12:00:00Z"));
    expect(g.hijri).toBe(false);
    expect(g.title).toBe("December 2026");
    expect(g.days).toHaveLength(31);
    expect(g.from).toBe("2026-12-01");
    expect(g.to).toBe("2026-12-31");
    // 1 December 2026 is a Tuesday: Sa Su Mo come first.
    expect(g.leading).toBe(3);
  });
});

describe("hijriMonthLabel", () => {
  it("names the Hijri month and year of a date", () => {
    expect(hijriMonthLabel("2026-12-05")).toMatch(/1448$/);
  });

  it("is null when Intl gives NaN", () => {
    breakHijri();
    expect(hijriMonthLabel("2026-12-05")).toBeNull();
  });
});
