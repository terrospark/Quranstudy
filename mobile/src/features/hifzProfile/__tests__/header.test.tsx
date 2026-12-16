import { render, screen } from "@testing-library/react-native";
import type { HifzSummary } from "../../../api/types";
import { JUZ_SIZES } from "../../progress/quranIndex";
import { JourneyHero, juzShares } from "../JourneyHero";

function summary(juzs: HifzSummary["juzs"]): HifzSummary {
  return { memorized: 0, learning: 0, chapters: {}, juzs };
}

const count = (key: number, memorized: number, learning = 0) => ({
  key,
  memorized,
  learning,
  lastReviewedAt: null,
});

const amma = summary({ 30: count(30, JUZ_SIZES[29]!), 29: count(29, 18, 6) });
const empty = summary({});

const allText = () => JSON.stringify(screen.toJSON());

describe("juzShares", () => {
  it("gives 30 shares, held and learning as fractions of each juz", () => {
    const shares = juzShares(amma);
    expect(shares).toHaveLength(30);
    expect(shares[29]).toEqual({ held: 1, learning: 0 });
    expect(shares[28]!.held).toBeCloseTo(18 / JUZ_SIZES[28]!);
    expect(shares[28]!.learning).toBeCloseTo(6 / JUZ_SIZES[28]!);
    expect(shares[0]).toEqual({ held: 0, learning: 0 });
  });

  it("never goes above 1", () => {
    const shares = juzShares(summary({ 1: count(1, 999, 999) }));
    expect(shares[0]!.held + shares[0]!.learning).toBeLessThanOrEqual(1);
  });
});

describe("JourneyHero", () => {
  it("shows ayat memorized out of the whole Quran, and what is complete", async () => {
    await render(
      <JourneyHero
        summary={{ ...amma, memorized: 612, learning: 24 }}
        wholeSurahs={39}
      />,
    );
    expect(screen.getByTestId("journey-memorized")).toBeTruthy();
    const text = allText();
    expect(text).toContain("612");
    expect(text).toContain("of 6,236 ayat");
    expect(text).toContain("39");
    expect(text).toContain("surahs complete");
    expect(text).toContain("juz complete");
    expect(text).toContain("ayat being learned");
    expect(text).not.toContain("Your memorizing");
    expect(screen.queryByText(/%/)).toBeNull();
    expect(
      screen.getByTestId("journey-ring").props.accessibilityLabel,
    ).toContain("612 of 6,236 ayat memorized");
  });

  it("starts from nothing without odd numbers", async () => {
    await render(<JourneyHero summary={empty} wholeSurahs={0} />);
    expect(allText()).toContain("of 6,236 ayat");
    expect(allText()).not.toMatch(/NaN|Infinity/);
  });
});
