import { fireEvent, render, screen } from "@testing-library/react-native";
import type { HifzSummary } from "../../../api/types";
import { JUZ_SIZES } from "../../progress/quranIndex";
import { MushafShelf } from "../MushafShelf";
import { juzShares, ProfileHeader } from "../ProfileHeader";
import { StatRow } from "../StatRow";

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

describe("ProfileHeader", () => {
  it("names the highest complete juz and counts juz held", async () => {
    await render(
      <ProfileHeader
        name="Abdullah"
        since="2026-02-09"
        summary={amma}
        onEdit={() => {}}
      />,
    );
    expect(screen.getByText("Abdullah")).toBeTruthy();
    expect(allText()).toContain("Ḥāfiẓ of Juz ʿAmma");
    expect(allText()).toContain("1 of 30 juz");
  });

  it("shows no title before a juz is complete", async () => {
    await render(
      <ProfileHeader
        name="Abdullah"
        since={null}
        summary={empty}
        onEdit={() => {}}
      />,
    );
    expect(allText()).not.toContain("Ḥāfiẓ");
    expect(allText()).toContain("0 of 30 juz");
  });

  it("opens the profile editor", async () => {
    const onEdit = jest.fn();
    await render(
      <ProfileHeader
        name="Abdullah"
        since={null}
        summary={empty}
        onEdit={onEdit}
      />,
    );
    await fireEvent.press(screen.getByTestId("profile-edit"));
    expect(onEdit).toHaveBeenCalled();
  });

  it("never draws NaN in the ring", async () => {
    await render(
      <ProfileHeader name="" since={null} summary={amma} onEdit={() => {}} />,
    );
    expect(allText()).not.toMatch(/NaN|Infinity/);
  });
});

describe("StatRow", () => {
  it("shows the four counts", async () => {
    await render(<StatRow ayat={612} surahs={39} juz={1} days={41} />);
    for (const n of ["612", "39", "1", "41"])
      expect(screen.getByText(n)).toBeTruthy();
  });
});

describe("MushafShelf", () => {
  it("names a juz on first tap and opens it on the second", async () => {
    const onOpenJuz = jest.fn();
    await render(<MushafShelf summary={amma} onOpenJuz={onOpenJuz} />);
    await fireEvent.press(screen.getByTestId("juz-29"));
    expect(onOpenJuz).not.toHaveBeenCalled();
    expect(allText()).toContain(
      `Juz 29 · 18 of ${JUZ_SIZES[28]} ayat memorized`,
    );
    await fireEvent.press(screen.getByTestId("juz-29"));
    expect(onOpenJuz).toHaveBeenCalledWith(29);
  });

  it("speaks each spine in ayat, not percent", async () => {
    await render(<MushafShelf summary={amma} onOpenJuz={() => {}} />);
    expect(
      screen.getByLabelText(`Juz 29, 18 of ${JUZ_SIZES[28]} ayat memorized`),
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        `Juz 30, ${JUZ_SIZES[29]} of ${JUZ_SIZES[29]} ayat memorized`,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
  });
});
