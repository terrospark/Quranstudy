import { render, screen } from "@testing-library/react-native";
import { copy } from "../../../copy";
import { MushafAyah } from "../MushafAyah";

jest.mock("../../reader/studyGlyph", () => ({ useStudyGlyph: () => undefined }));

const verse = {
  verseKey: "1:6",
  words: [1, 2, 3].map((p) => ({
    position: p,
    location: `1:6:${p}`,
    charType: "word",
    textUthmani: `w${p}`,
    translation: { text: `gloss ${p}` },
  })),
} as never;

describe("MushafAyah frames", () => {
  it("lets a screen reader hear a framed result word, with its meaning when allowed", async () => {
    await render(<MushafAyah verse={verse} marked={["1:6:3"]} frames={{ "1:6:2": "partner" }} speakGloss />);
    expect(screen.getByLabelText(`w3, gloss 3, ${copy.wordFrameMarked}`)).toBeTruthy();
    expect(screen.getByLabelText(`w2, gloss 2, ${copy.wordFramePartner}`)).toBeTruthy();
  });

  it("never speaks the meaning while the word is being looked for", async () => {
    await render(<MushafAyah verse={verse} frames={{ "1:6:1": "missed" }} onWordPress={jest.fn()} />);
    expect(screen.getByLabelText(`w1, ${copy.wordFrameMissed}`)).toBeTruthy();
    expect(screen.getByLabelText("w3")).toBeTruthy();
  });

  it("says a screen's own note in place of the frame's words, and nothing for an empty one", async () => {
    await render(
      <MushafAyah
        verse={verse}
        marked={["1:6:1"]}
        frames={{ "1:6:2": "partner" }}
        notes={{ "1:6:1": "", "1:6:2": "learned here" }}
        onWordPress={jest.fn()}
      />,
    );
    expect(screen.getByLabelText("w1").props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByLabelText("w2, learned here")).toBeTruthy();
  });
});
