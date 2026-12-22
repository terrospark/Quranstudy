import type { Verse, Word } from "../../../api/types";
import {
  buildMeaningQuestion,
  buildRenderBack,
  lessonVerseKeys,
  mushafWord,
  quranFoundationGloss,
  RENDER_BACK_MAX_WORDS,
  tileFits,
  turned,
} from "../ayahLesson";

function word(location: string, gloss: string | null, charType = "word"): Word {
  return {
    location,
    charType,
    textUthmani: `w${location}`,
    translation: gloss === null ? undefined : { text: gloss },
  } as unknown as Word;
}

function verse(verseKey: string, words: Word[]): Verse {
  return { verseKey, words } as unknown as Verse;
}

// Glosses as Quran Foundation's word-by-word sends them for 1:1 and 1:2.
const VERSES = new Map<string, Verse>([
  [
    "1:1",
    verse("1:1", [
      word("1:1:1", "In (the) name"),
      word("1:1:2", "(of) Allah"),
      word("1:1:3", "the Most Gracious"),
      word("1:1:4", "the Most Merciful"),
      word("1:1:5", "(1)", "end"),
    ]),
  ],
  [
    "1:2",
    verse("1:2", [
      word("1:2:1", "All praises and thanks"),
      word("1:2:2", "(be) to Allah"),
    ]),
  ],
]);

describe("ayahLesson", () => {
  it("finds Mushaf words by location and never returns an ayah marker", () => {
    expect(mushafWord(VERSES, "1:1:3")?.location).toBe("1:1:3");
    expect(mushafWord(VERSES, "1:1:5")).toBeUndefined();
    expect(mushafWord(VERSES, "2:255:1")).toBeUndefined();
  });

  it("reads only Quran Foundation's gloss, trimmed, or null", () => {
    expect(quranFoundationGloss(word("1:1:1", "  In (the) name "))).toBe(
      "In (the) name",
    );
    expect(quranFoundationGloss(word("1:1:1", "   "))).toBeNull();
    expect(quranFoundationGloss(word("1:1:1", null))).toBeNull();
    expect(quranFoundationGloss(undefined)).toBeNull();
  });

  it("builds a question whose options are the three words’ own glosses, with the answer marked", () => {
    const q = buildMeaningQuestion(
      {
        id: "drill-1",
        location: "1:1:3",
        distractors: [
          { verseKey: "1:1", location: "1:1:1" },
          { verseKey: "1:2", location: "1:2:1" },
        ],
      },
      VERSES,
    );
    expect(q).not.toBeNull();
    expect(q!.location).toBe("1:1:3");
    expect(q!.options.map((o) => o.gloss).sort()).toEqual(
      ["All praises and thanks", "In (the) name", "the Most Gracious"].sort(),
    );
    expect(q!.options[q!.answerIndex]).toEqual({
      location: "1:1:3",
      gloss: "the Most Gracious",
    });
  });

  it("puts the answer in the same place every time for one drill, and not always first", () => {
    const make = (id: string) =>
      buildMeaningQuestion(
        {
          id,
          location: "1:1:3",
          distractors: [
            { verseKey: "1:1", location: "1:1:1" },
            { verseKey: "1:2", location: "1:2:1" },
          ],
        },
        VERSES,
      )!.answerIndex;
    expect(make("same")).toBe(make("same"));
    const positions = new Set(
      Array.from({ length: 30 }, (_, i) => make(`drill-${i}`)),
    );
    expect(positions.size).toBeGreaterThan(1);
  });

  it("skips a question that cannot be asked fairly", () => {
    const ask = (location: string, others: string[]) =>
      buildMeaningQuestion(
        {
          id: "x",
          location,
          distractors: others.map((l) => ({
            verseKey: l.split(":").slice(0, 2).join(":"),
            location: l,
          })),
        },
        VERSES,
      );
    // The same word twice would offer two identical options.
    expect(ask("1:1:2", ["1:1:2", "1:2:1"])).toBeNull();
    // A distractor that is not loaded has no gloss to show.
    expect(ask("1:1:2", ["1:1:1", "2:255:1"])).toBeNull();
    // An ayah marker is not a word.
    expect(ask("1:1:2", ["1:1:1", "1:1:5"])).toBeNull();
    // Too few options.
    expect(ask("1:1:2", ["1:1:1"])).toBeNull();
  });

  it("treats glosses that read the same as one", () => {
    const verses = new Map(VERSES);
    verses.set("9:1", verse("9:1", [word("9:1:1", "of Allah")]));
    const q = buildMeaningQuestion(
      {
        id: "x",
        location: "1:1:2",
        distractors: [
          { verseKey: "9:1", location: "9:1:1" },
          { verseKey: "1:1", location: "1:1:1" },
        ],
      },
      verses,
    );
    expect(q).toBeNull();
  });

  it("lists every verse a lesson needs once, in lesson order", () => {
    expect(
      lessonVerseKeys({
        beats: {
          encounter: { ayahs: [{ verseKey: "1:1" }, { verseKey: "1:3" }] },
          drills: [
            {
              verseKey: "1:1",
              distractors: [{ verseKey: "1:2", location: "1:2:1" }],
            },
          ],
          unlockAyah: { verseKey: "1:3" },
        },
      }),
    ).toEqual(["1:1", "1:3", "1:2"]);
  });

  describe("read it back (render-back)", () => {
    it("makes one slot per glossed word in Mushaf order and skips the ayah marker", () => {
      const rb = buildRenderBack(VERSES.get("1:1")!)!;
      expect(rb.verseKey).toBe("1:1");
      expect(rb.slots.map((s) => s.location)).toEqual([
        "1:1:1",
        "1:1:2",
        "1:1:3",
        "1:1:4",
      ]);
      expect(rb.slots.map((s) => s.gloss)).toEqual([
        "In (the) name",
        "(of) Allah",
        "the Most Gracious",
        "the Most Merciful",
      ]);
    });

    it("holds every gloss once in the tray, never in reading order, and stably", () => {
      const rb = buildRenderBack(VERSES.get("1:1")!)!;
      expect(rb.tiles.map((t) => t.key).sort()).toEqual(
        rb.slots.map((s) => s.key).sort(),
      );
      expect(rb.tiles.map((t) => t.key)).not.toEqual(
        rb.slots.map((s) => s.key),
      );
      expect(buildRenderBack(VERSES.get("1:1")!)!.tiles).toEqual(rb.tiles);
    });

    it("merges glosses that read the same into one tile used twice; either fits", () => {
      const rb = buildRenderBack(
        verse("112:3", [
          word("112:3:1", "Not"),
          word("112:3:2", "He begets"),
          word("112:3:3", "and not"),
          word("112:3:4", "not"),
        ]),
      )!;
      const not = rb.tiles.find((t) => t.key === "not")!;
      expect(not.uses).toBe(2);
      expect(tileFits(rb.slots[0]!, not)).toBe(true);
      expect(tileFits(rb.slots[3]!, not)).toBe(true);
      expect(tileFits(rb.slots[1]!, not)).toBe(false);
    });

    it("leaves out words without a gloss and declines ayahs that cannot be read back fairly", () => {
      const rb = buildRenderBack(
        verse("9:9", [
          word("9:9:1", "They exchange"),
          word("9:9:2", null),
          word("9:9:3", "the Verses"),
        ]),
      )!;
      expect(rb.slots.map((s) => s.location)).toEqual(["9:9:1", "9:9:3"]);
      expect(
        buildRenderBack(
          verse("9:1", [word("9:1:1", "Freedom"), word("9:1:2", "(1)", "end")]),
        ),
      ).toBeNull();
      expect(
        buildRenderBack(
          verse("9:2", [word("9:2:1", "not"), word("9:2:2", "Not")]),
        ),
      ).toBeNull();
      const long = Array.from({ length: RENDER_BACK_MAX_WORDS + 1 }, (_, i) =>
        word(`2:282:${i + 1}`, `w${i}`),
      );
      expect(buildRenderBack(verse("2:282", long))).toBeNull();
    });
  });
});

describe("turned", () => {
  const q = {
    location: "1:1:1",
    options: ["a", "b", "c"].map((gloss) => ({ location: gloss, gloss })),
    answerIndex: 0,
  };

  it("moves the meanings and keeps the right one right", () => {
    for (const by of [0, 1, 2, 3, 4, 7]) {
      const t = turned(q, by);
      expect(t.options[t.answerIndex]!.gloss).toBe("a");
      expect([...t.options].map((o) => o.gloss).sort()).toEqual(["a", "b", "c"]);
    }
    expect(turned(q, 1).answerIndex).not.toBe(q.answerIndex);
    expect(turned(q, 2).answerIndex).not.toBe(turned(q, 1).answerIndex);
  });
});
