import { fireEvent, render, screen } from "@testing-library/react-native";
import type { GrammarCatalog, GrammarItem } from "../../../api/grammar";
import { copy } from "../../../copy";
import { fieldMarkFor, fieldMarkItems, fieldMarks } from "../fieldMarks";
import { FieldMarkLook } from "../FieldMarkLook";

const mockMutate = jest.fn();
jest.mock("../../../api/grammar", () => ({
  ...jest.requireActual("../../../api/grammar"),
  useReviewGrammarItem: () => ({ mutate: mockMutate }),
}));
jest.mock("../../../haptics", () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), success: jest.fn() },
}));
// The ayah is drawn by MushafItemCard from QF; here a stand-in exposes the tap and the frame.
jest.mock("../../grammar/MushafItem", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    MushafItemCard: (p: { marked: number[]; onPick?: (i: number) => void; locked?: boolean }) => (
      <>
        <Text testID="marked">{p.marked.join(",")}</Text>
        {[0, 1, 2].map((i) => (
          <Pressable key={i} testID={`word-${i}`} disabled={p.locked || !p.onPick} onPress={() => p.onPick?.(i)} />
        ))}
      </>
    ),
  };
});

const fatihah = (verse: number) => ({ kind: "quran" as const, chapter: 1, verse });
const tap: GrammarItem = {
  id: "naat.11", topic: "naat", type: "tap_mushaf", prompt: "Tap the adjective.", explanation: "It follows.",
  wordCount: 3, answer: 2, source: fatihah(6),
};
const mc: GrammarItem = {
  id: "cases.02", topic: "cases", type: "multiple_choice", prompt: "What case?", explanation: "Object.",
  mushaf: { marked: 2 }, options: ["marfū'", "mansūb", "majrūr"], answer: 1, source: fatihah(6),
};
const catalogOf = (items: GrammarItem[]): GrammarCatalog => ({
  version: 1, topics: [], items, byId: new Map(items.map((i) => [i.id, i])),
});

beforeEach(() => mockMutate.mockReset());

describe("fieldMarks", () => {
  it("has marks only on the ayat with curated Mushaf items, in ayah order", () => {
    expect(fieldMarks().map((m) => m.verseKey)).toEqual(["1:2", "1:5", "1:6"]);
    expect(fieldMarkFor("1:1")).toBeNull();
    expect(fieldMarkFor("1:7")).toBeNull();
    expect(fieldMarkFor(null)).toBeNull();
  });

  it("keeps only served items about the same ayah, in the mark's order", () => {
    const mark = fieldMarkFor("1:6")!;
    expect(fieldMarkItems(mark, undefined)).toEqual([]);
    expect(fieldMarkItems(mark, catalogOf([mc, tap])).map((i) => i.id)).toEqual(["naat.11", "cases.02"]);
    // An item that moved to another ayah, or lost its Mushaf form, is not asked here.
    const moved = { ...tap, source: fatihah(5) };
    const typed = { ...mc, mushaf: undefined, arabic: "x" } as GrammarItem;
    expect(fieldMarkItems(mark, catalogOf([moved, typed]))).toEqual([]);
  });

  it("names every mark in plain words first, then the term", () => {
    for (const m of fieldMarks()) {
      expect(m.title.length).toBeGreaterThan(0);
      expect(m.note.length).toBeGreaterThan(0);
      expect(m.term.length).toBeGreaterThan(0);
      // No Arabic letters in the English notes: the ayah is the only Arabic, drawn from QF.
      expect(`${m.title} ${m.note} ${m.term}`).not.toMatch(/[؀-ۿ]/);
    }
  });
});

describe("FieldMarkLook", () => {
  const mark = fieldMarkFor("1:6")!;

  it("asks each item on the Mushaf, sends only the first answer, then finishes", async () => {
    const onDone = jest.fn();
    await render(<FieldMarkLook mark={mark} items={[tap, mc]} learnerId="L1" onDone={onDone} />);
    expect(screen.getByText(mark.title)).toBeTruthy();
    expect(screen.getByText(mark.term)).toBeTruthy();
    expect(screen.getByTestId("marked").props.children).toBe("");

    // A wrong tap: framed with the right word, rated once, and the words lock.
    await fireEvent.press(screen.getByTestId("word-0"));
    expect(screen.getByTestId("marked").props.children).toBe("3,1");
    expect(screen.getByText(copy.quizIncorrect)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("word-2"));
    expect(mockMutate).toHaveBeenCalledTimes(1);
    expect(mockMutate.mock.calls[0][0]).toMatchObject({ itemId: "naat.11", correctFirstTry: false, usedHint: false });

    await fireEvent.press(screen.getByTestId("field-mark-next"));
    expect(screen.getByTestId("marked").props.children).toBe("2");
    await fireEvent.press(screen.getByTestId("field-mark-option-1"));
    expect(screen.getByText(copy.quizCorrect)).toBeTruthy();
    expect(mockMutate).toHaveBeenCalledTimes(2);
    expect(mockMutate.mock.calls[1][0]).toMatchObject({ itemId: "cases.02", correctFirstTry: true });
    expect(screen.getByText(copy.fieldMarkFinish)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("field-mark-next"));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("lets the Learner leave with Not now, without rating anything", async () => {
    const onDone = jest.fn();
    await render(<FieldMarkLook mark={mark} items={[tap]} learnerId="L1" onDone={onDone} />);
    await fireEvent.press(screen.getByTestId("field-mark-not-now"));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(mockMutate).not.toHaveBeenCalled();
  });
});
