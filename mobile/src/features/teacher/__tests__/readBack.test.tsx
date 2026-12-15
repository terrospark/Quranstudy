import { fireEvent, render, screen } from "@testing-library/react-native";
import type { Verse, Word } from "../../../api/types";
import { buildRenderBack } from "../ayahLesson";
import { ReadBack } from "../ReadBack";
import { useLessonProgress } from "../lessonProgress";

jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../../haptics", () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn(), complete: jest.fn() },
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
    // A slip is noted quietly; there is no running count of mistakes.
    expect(screen.queryByText("Slips: 1")).toBeNull();
    expect(screen.getByTestId("read-back-tile-he").props.accessibilityHint).toBeTruthy();

    for (const key of ["say", "he", "is allah", "the one"]) {
      await fireEvent.press(screen.getByTestId(`read-back-tile-${key}`));
    }
    expect(screen.queryByTestId("read-back-tile-say")).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ slips: 1 });
  });

  it("writes each meaning on its numbered allo line, in the Mushaf's order", async () => {
    const readBack = buildRenderBack(VERSE)!;
    await render(<ReadBack verse={VERSE} readBack={readBack} onDone={jest.fn()} />);
    expect(screen.getByTestId("read-back-allo")).toBeTruthy();
    expect(screen.queryByText("Say")).toBeTruthy(); // the tile only
    await fireEvent.press(screen.getByTestId("read-back-tile-say"));
    expect(screen.queryByTestId("read-back-tile-say")).toBeNull();
    expect(screen.getByText("Say")).toBeTruthy(); // now written on line 1
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("4", { includeHiddenElements: true })).toBeTruthy();
  });

  it("picks a half-finished read-back up where the Learner left it", async () => {
    useLessonProgress.setState({ readBacks: {} });
    const readBack = buildRenderBack(VERSE)!;
    const first = await render(
      <ReadBack verse={VERSE} readBack={readBack} progressKey="lesson" onDone={jest.fn()} />,
    );
    await fireEvent.press(screen.getByTestId("read-back-tile-say"));
    await fireEvent.press(screen.getByTestId("read-back-tile-he"));
    await first.unmount();

    const onDone = jest.fn();
    await render(<ReadBack verse={VERSE} readBack={readBack} progressKey="lesson" onDone={onDone} />);
    expect(screen.getByTestId("read-back-resume")).toBeTruthy();
    expect(screen.queryByTestId("read-back-tile-say")).toBeNull();
    for (const key of ["is allah", "the one"]) {
      await fireEvent.press(screen.getByTestId(`read-back-tile-${key}`));
    }
    expect(onDone).toHaveBeenCalledWith({ slips: 0 });
    expect(useLessonProgress.getState().readBacks).toEqual({});
  });

  it("drops saved progress made for other meanings instead of finishing on mount", async () => {
    const readBack = buildRenderBack(VERSE)!;
    useLessonProgress.setState({
      readBacks: { "lesson:112:1": { signature: "other", filled: 7, used: {}, slips: 0 } },
    });
    const onDone = jest.fn();
    await render(<ReadBack verse={VERSE} readBack={readBack} progressKey="lesson" onDone={onDone} />);
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.queryByTestId("read-back-resume")).toBeNull();
    expect(screen.getByTestId("read-back-tile-say")).toBeTruthy();
  });

  it("starts fresh when the ayah changes under the same read-back", async () => {
    const onDone = jest.fn();
    const a = buildRenderBack(VERSE)!;
    const view = await render(<ReadBack verse={VERSE} readBack={a} onDone={onDone} />);
    for (const key of ["say", "he", "is allah", "the one"]) {
      await fireEvent.press(screen.getByTestId(`read-back-tile-${key}`));
    }
    expect(onDone).toHaveBeenCalledTimes(1);
    const b = { ...a, verseKey: "112:2" };
    await view.rerender(<ReadBack verse={VERSE} readBack={b} onDone={onDone} />);
    expect(screen.getByTestId("read-back-tile-say")).toBeTruthy();
    for (const key of ["say", "he", "is allah", "the one"]) {
      await fireEvent.press(screen.getByTestId(`read-back-tile-${key}`));
    }
    expect(onDone).toHaveBeenCalledTimes(2);
  });
});
