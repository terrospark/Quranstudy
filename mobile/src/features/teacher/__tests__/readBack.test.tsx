import { fireEvent, render, screen } from "@testing-library/react-native";
import type { Verse, Word } from "../../../api/types";
import { buildRenderBack } from "../ayahLesson";
import { ReadBack } from "../ReadBack";

jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../../haptics", () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() },
}));
jest.mock("../../../audio/player", () => ({
  usePlayer: { getState: () => ({ playWord: jest.fn() }) },
}));
// The Mushaf glyphs need fonts and QF pages; the read-back logic does not.
jest.mock("../MushafAyah", () => ({ MushafAyah: () => null }));

function word(location: string, gloss: string): Word {
  return {
    location,
    charType: "word",
    textUthmani: `w${location}`,
    translation: { text: gloss },
  } as unknown as Word;
}

const VERSE = {
  verseKey: "112:1",
  words: [
    word("112:1:1", "Say"),
    word("112:1:2", "He"),
    word("112:1:3", "(is) Allah"),
    word("112:1:4", "the One"),
  ],
} as unknown as Verse;

describe("ReadBack", () => {
  it("counts a wrong tile as a slip, fills words in order, and reports once", async () => {
    const readBack = buildRenderBack(VERSE)!;
    const onDone = jest.fn();
    await render(
      <ReadBack verse={VERSE} readBack={readBack} onDone={onDone} />,
    );

    await fireEvent.press(screen.getByTestId("read-back-tile-he"));
    expect(screen.getByText("Slips: 1")).toBeTruthy();

    for (const key of ["say", "he", "is allah", "the one"]) {
      await fireEvent.press(screen.getByTestId(`read-back-tile-${key}`));
    }
    expect(screen.queryByTestId("read-back-tile-say")).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ slips: 1 });
  });
});
