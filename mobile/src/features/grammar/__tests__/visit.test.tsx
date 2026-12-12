import { fireEvent, render, screen } from "@testing-library/react-native";
import type { GrammarItem } from "../../../api/grammar";
import { copy } from "../../../copy";
import { localDate } from "../../../api/dates";
import { CompareItems } from "../CompareItems";
import { STOPS, lessonStopFor, stopById, stopText, stopsInRoom, ROOMS } from "../stops";
import { Visit } from "../Visit";
import { gradedToday, useVisits } from "../visitStore";

const mockMutate = jest.fn();
let mockLang = "en";
jest.mock("../../../api/grammar", () => ({
  ...jest.requireActual("../../../api/grammar"),
  useReviewGrammarItem: () => ({ mutate: mockMutate }),
}));
jest.mock("../../../i18n/store", () => ({
  ...jest.requireActual("../../../i18n/store"),
  useLanguageCode: () => mockLang,
}));
jest.mock("../../../haptics", () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), success: jest.fn() },
}));
// The ayah comes from Quran Foundation; a stand-in verse with three words.
jest.mock("../../../api/queries", () => ({
  ...jest.requireActual("../../../api/queries"),
  useVerseByKey: (key: string) => ({
    data: {
      verseKey: key,
      words: [1, 2, 3].map((p) => ({ position: p, location: `${key}:${p}`, charType: "word", translation: { text: `gloss ${p}` } })),
    },
    isError: false,
    refetch: jest.fn(),
  }),
}));
// MushafAyah draws QCF glyphs; the stand-in exposes taps, the marked words and the frames.
jest.mock("../../teacher/MushafAyah", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    MushafAyah: (p: {
      verse: { words: { position: number; location: string }[] };
      marked?: string[];
      frames?: Record<string, string>;
      onWordPress?: (w: { position: number }) => void;
    }) => (
      <>
        <Text testID="marked">{(p.marked ?? []).join(",")}</Text>
        <Text testID="frames">{JSON.stringify(p.frames ?? {})}</Text>
        {p.verse.words.map((w) => (
          <Pressable key={w.position} testID={`word-${w.position}`} disabled={!p.onWordPress} onPress={() => p.onWordPress?.(w)} />
        ))}
      </>
    ),
  };
});
jest.mock("../MushafItem", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    ...jest.requireActual("../MushafItem"),
    MushafItemCard: (p: { marked: number[]; missed?: number[]; onPick?: (i: number) => void; locked?: boolean }) => (
      <>
        <Text testID="item-marked">{p.marked.join(",")}</Text>
        <Text testID="item-missed">{(p.missed ?? []).join(",")}</Text>
        {[0, 1, 2].map((i) => (
          <Pressable key={i} testID={`item-word-${i}`} disabled={p.locked || !p.onPick} onPress={() => p.onPick?.(i)} />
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
  id: "cases.02", topic: "cases", type: "multiple_choice", prompt: "What case?", explanation: "Second object.",
  mushaf: { marked: 2 }, options: ["marfū'", "mansūb", "majrūr"], answer: 1, source: fatihah(6),
};

beforeEach(() => {
  mockMutate.mockReset();
  mockLang = "en";
  useVisits.setState({ graded: {}, pinned: {} });
});

describe("onFound", () => {
  it("fires on the right word, not on Show me", async () => {
    const stop = stopById("route-i")!;
    const onFound = jest.fn();
    await render(<Visit stop={{ ...stop, verseKey: "1:1", answer: [3] }} learnerId="L1" onDone={jest.fn()} doneLabel="Done" onFound={onFound} />);
    await fireEvent.press(screen.getByTestId("word-1"));
    await fireEvent.press(screen.getByTestId("word-2"));
    await fireEvent.press(screen.getByTestId("visit-show-me"));
    expect(onFound).not.toHaveBeenCalled();
    await render(<Visit stop={{ ...stop, verseKey: "1:1", answer: [2, 3] }} learnerId="L1" onDone={jest.fn()} doneLabel="Done" onFound={onFound} />);
    await fireEvent.press(screen.getByTestId("word-3"));
    expect(onFound).toHaveBeenCalledTimes(1);
  });
});

describe("stops", () => {
  it("hold no Quran Arabic: only verse keys, QF positions and UI-font terms", () => {
    for (const s of STOPS) {
      expect(s.verseKey).toMatch(/^\d+:\d+$/);
      for (const p of [...s.answer, ...(s.partner ?? [])]) expect(Number.isInteger(p) && p > 0).toBe(true);
      const t = s.text.en;
      expect(`${t.question} ${t.light} ${t.name} ${t.term} ${t.rule}`).not.toMatch(/[؀-ۿ]/);
    }
  });

  it("grade only the reviewed Fātiḥah Stops, each with curated items", () => {
    const graded = STOPS.filter((s) => s.graded);
    expect(graded.map((s) => s.verseKey)).toEqual(["1:2", "1:5", "1:6"]);
    for (const s of graded) expect(s.itemIds.length).toBeGreaterThan(0);
    for (const s of STOPS.filter((x) => !x.graded)) expect(s.itemIds).toEqual([]);
  });

  it("have unique ids, a room each, and a lesson Stop only on Al-Fātiḥah", () => {
    expect(new Set(STOPS.map((s) => s.id)).size).toBe(STOPS.length);
    expect([...ROOMS.flatMap(stopsInRoom), ...stopsInRoom('route')]).toHaveLength(STOPS.length);
    expect(lessonStopFor("1:6")?.id).toBe("fatihah-straight");
    expect(lessonStopFor("1:1")).toBeUndefined();
    expect(lessonStopFor("96:2")).toBeUndefined();
    expect(lessonStopFor(null)).toBeUndefined();
  });

  it("fall back to English for Hausa and say so", () => {
    const s = stopById("idafa-king")!;
    expect(stopText(s, "ha")).toEqual({ text: s.text.en, fallback: true });
    expect(stopText(s, "en").fallback).toBe(false);
    expect(stopText(s, "ar").fallback).toBe(true);
    // The Fātiḥah Stops have Hausa text, and 1:5 asks for the worshipping word only.
    expect(stopText(stopById("fatihah-we")!, "ha").fallback).toBe(false);
    expect(stopById("fatihah-we")!.answer).toEqual([2]);
  });
});

describe("Visit", () => {
  it("lights the word only once it is found, then names the idea", async () => {
    const stop = stopById("fatihah-straight")!;
    const onDone = jest.fn();
    await render(<Visit stop={stop} learnerId="L1" onDone={onDone} doneLabel="Done" />);
    expect(screen.getByText(stop.text.en.question)).toBeTruthy();
    expect(screen.queryByText(stop.text.en.name)).toBeNull();
    expect(screen.getByTestId("marked").props.children).toBe("");

    await fireEvent.press(screen.getByTestId("word-1"));
    // A miss names the tapped word by its Quran Foundation meaning.
    expect(screen.getByTestId("visit-missed")).toHaveTextContent(`${copy.visitThatMeans} “gloss 1”. ${copy.teacherTryAnother}`);
    expect(screen.getByTestId("frames").props.children).toContain('"1:6:1":"missed"');
    expect(screen.queryByText(stop.text.en.name)).toBeNull();

    await fireEvent.press(screen.getByTestId("word-3"));
    expect(screen.getByTestId("marked").props.children).toBe("1:6:3");
    expect(screen.getByTestId("frames").props.children).toBe('{"1:6:2":"partner"}');
    expect(screen.getByText(stop.text.en.name)).toBeTruthy();
    expect(screen.getByText(stop.text.en.rule)).toBeTruthy();
    // No catalog: nothing to compare, the Visit ends.
    await fireEvent.press(screen.getByTestId("visit-next"));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("offers Show me after two misses, and never grades a draft", async () => {
    const stop = stopById("past-created")!;
    await render(<Visit stop={stop} learnerId="L1" catalog={[tap, mc]} onDone={jest.fn()} doneLabel="Done" />);
    expect(screen.queryByTestId("visit-show-me")).toBeNull();
    await fireEvent.press(screen.getByTestId("word-2"));
    await fireEvent.press(screen.getByTestId("word-3"));
    await fireEvent.press(screen.getByTestId("visit-show-me"));
    expect(screen.getByTestId("visit-draft")).toBeTruthy();
    expect(screen.getByText("Done")).toBeTruthy();
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("keeps a label for this Learner", async () => {
    const stop = stopById("idafa-king")!;
    await render(<Visit stop={stop} learnerId="L1" onDone={jest.fn()} doneLabel="Done" />);
    await fireEvent.press(screen.getByTestId("word-2"));
    await fireEvent.press(screen.getByTestId("visit-keep"));
    expect(useVisits.getState().pinned).toEqual({ L1: ["idafa-king"] });
    expect(screen.getByText(copy.visitKept)).toBeTruthy();
  });

  it("says Hausa is coming when it shows English to a Hausa reader", async () => {
    mockLang = "ha";
    await render(<Visit stop={stopById("dual-eyes")!} learnerId="L1" onDone={jest.fn()} doneLabel="Done" />);
    expect(screen.getByText(copy.visitHausaComing)).toBeTruthy();
  });

  it("goes on to Compare on a reviewed Stop", async () => {
    const stop = stopById("fatihah-straight")!;
    await render(<Visit stop={stop} learnerId="L1" catalog={[tap, mc]} onDone={jest.fn()} doneLabel="Done" />);
    await fireEvent.press(screen.getByTestId("word-3"));
    await fireEvent.press(screen.getByTestId("visit-next"));
    expect(screen.getByTestId("compare-items")).toBeTruthy();
    expect(screen.getByText(tap.prompt)).toBeTruthy();
  });
});

describe("CompareItems", () => {
  it("grades the first answer once, tells right from picked in words, then finishes", async () => {
    const onDone = jest.fn();
    await render(<CompareItems items={[tap, mc]} learnerId="L1" onDone={onDone} doneLabel="Finish" />);
    await fireEvent.press(screen.getByTestId("item-word-0"));
    expect(screen.getByTestId("item-marked").props.children).toBe("3");
    expect(screen.getByTestId("item-missed").props.children).toBe("1");
    expect(mockMutate).toHaveBeenCalledTimes(1);
    expect(mockMutate.mock.calls[0][0]).toMatchObject({ itemId: "naat.11", correctFirstTry: false });
    await fireEvent.press(screen.getByTestId("item-word-2"));
    expect(mockMutate).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId("compare-next"));
    await fireEvent.press(screen.getByTestId("compare-option-1"));
    expect(screen.getByText(`✓ ${copy.compareRight}`)).toBeTruthy();
    expect(mockMutate).toHaveBeenCalledTimes(2);
    expect(mockMutate.mock.calls[1][0]).toMatchObject({ itemId: "cases.02", correctFirstTry: true });
    await fireEvent.press(screen.getByTestId("compare-next"));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("counts an item as graded only once its save succeeds", async () => {
    await render(<CompareItems items={[tap]} learnerId="L1" onDone={jest.fn()} doneLabel="Finish" />);
    await fireEvent.press(screen.getByTestId("item-word-2"));
    expect(gradedToday(useVisits.getState().graded, "L1", "naat.11", localDate())).toBe(false);
    mockMutate.mock.calls[0][1].onSuccess();
    expect(gradedToday(useVisits.getState().graded, "L1", "naat.11", localDate())).toBe(true);
  });

  it("says the questions are in English for a Hausa reader", async () => {
    mockLang = "ha";
    await render(<CompareItems items={[tap]} learnerId="L1" onDone={jest.fn()} doneLabel="Finish" />);
    expect(screen.getByTestId("compare-lang-note")).toHaveTextContent(copy.visitHausaComing);
  });

  it("does not grade an item twice on the same day (resume, replay, Grammar after the lesson)", async () => {
    useVisits.getState().markGraded("L1", "naat.11", localDate());
    await render(<CompareItems items={[tap]} learnerId="L1" onDone={jest.fn()} doneLabel="Finish" />);
    await fireEvent.press(screen.getByTestId("item-word-2"));
    expect(mockMutate).not.toHaveBeenCalled();
    // Another Learner on the same phone is graded.
    expect(gradedToday(useVisits.getState().graded, "L2", "naat.11", localDate())).toBe(false);
  });

  it("forgets earlier days when it records a new one", () => {
    useVisits.setState({ graded: { "L1:naat.11": "2020-01-01" }, pinned: {} });
    useVisits.getState().markGraded("L1", "cases.02", "2020-01-02");
    expect(useVisits.getState().graded).toEqual({ "L1:cases.02": "2020-01-02" });
  });
});
