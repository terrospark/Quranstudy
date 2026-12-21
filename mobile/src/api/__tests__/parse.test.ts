import {
  parseAyahAudio,
  parseChapterAudio,
  parseChapterReciter,
  parseAlQuranCloudReciter,
  parseMp3QuranReciter,
  parseHifzProfile,
  parseHifzSummary,
  parseMe,
  parseVerse,
  parseVersePage,
  parseDailyPortion,
  parseWord,
} from "../parse";

describe("parseAyahAudio", () => {
  it("keeps only well-formed segment tuples", () => {
    const a = parseAyahAudio({
      verse_key: "1:1",
      url: "u",
      segments: [
        [1, 0, 500],
        [2, "x", 9],
        [3, 600],
      ],
    });
    expect(a.segments).toEqual([{ position: 1, startMs: 0, endMs: 500 }]);
  });

  it("defaults missing segments to []", () => {
    expect(parseAyahAudio({ verse_key: "1:1", url: "u" }).segments).toEqual([]);
    expect(parseAyahAudio(null).segments).toEqual([]);
  });
});

describe("chapter recitation parsing", () => {
  it("parses chapter-reciter resources with their nested style label", () => {
    expect(
      parseChapterReciter({
        id: 97,
        name: "Yasser ad-Dussary",
        style: { name: "Murattal" },
      }),
    ).toEqual({
      id: 97,
      name: "Yasser ad-Dussary",
      style: "Murattal",
      kind: "chapter",
      source: "qf",
    });
  });

  it("parses an AlQuranCloud audio edition as a source-qualified string ID", () => {
    expect(
      parseAlQuranCloudReciter({
        id: "ar.abdullahbasfar",
        name: "Abdullah Basfar",
      }),
    ).toEqual({
      id: "ar.abdullahbasfar",
      name: "Abdullah Basfar",
      style: null,
      kind: "ayah",
      source: "alquranCloud",
    });
  });

  it("parses an mp3quran.net read as a whole-surah reciter, falling back to the Arabic name", () => {
    expect(
      parseMp3QuranReciter({
        id: 5,
        name: "Ahmad Al-Ajmy",
        arabic_name: "أحمد العجمي",
        style: "Murattal",
      }),
    ).toEqual({
      id: 5,
      name: "Ahmad Al-Ajmy",
      style: "Murattal",
      kind: "chapter",
      source: "mp3quran",
    });
    expect(
      parseMp3QuranReciter({ id: 9, name: "", arabic_name: "أحمد العجمي" }),
    ).toMatchObject({ name: "أحمد العجمي", style: null });
  });

  it("maps one chapter audio URL to valid per-ayah absolute intervals", () => {
    const audio = parseChapterAudio({
      audio_file: {
        audio_url: "https://audio.example/surah-2.mp3",
        timestamps: [
          {
            verse_key: "2:1",
            timestamp_from: 1200,
            timestamp_to: 3400,
            segments: [[1, 1300, 1900]],
          },
          {
            verse_key: "2:2",
            timestamp_from: 3500,
            timestamp_to: 5600,
            segments: [[1, 3510, 4000]],
          },
          {
            verse_key: "bad",
            timestamp_from: 0,
            timestamp_to: 100,
            segments: [],
          },
          {
            verse_key: "2:3",
            timestamp_from: 700,
            timestamp_to: 600,
            segments: [],
          },
        ],
      },
    });
    expect(audio).toEqual([
      {
        verseKey: "2:1",
        url: "https://audio.example/surah-2.mp3",
        startMs: 1200,
        endMs: 3400,
        segments: [{ position: 1, startMs: 1300, endMs: 1900 }],
      },
      {
        verseKey: "2:2",
        url: "https://audio.example/surah-2.mp3",
        startMs: 3500,
        endMs: 5600,
        segments: [{ position: 1, startMs: 3510, endMs: 4000 }],
      },
    ]);
  });

  it("rejects relative chapter-audio URLs", () => {
    expect(
      parseChapterAudio({
        audio_file: { audio_url: "/surah.mp3", timestamps: [] },
      }),
    ).toEqual([]);
    // An untimed recording plays as one stretch for the whole surah.
    expect(
      parseChapterAudio({
        audio_file: {
          chapter_id: 2,
          audio_url: "https://x/002.mp3",
          timestamps: [],
        },
      }),
    ).toEqual([{ verseKey: "2:1", url: "https://x/002.mp3", segments: [] }]);
  });

  it("repairs an ayah that repeats the previous ayah's times, and skips one left with no room", () => {
    const audio = parseChapterAudio({
      audio_file: {
        audio_url: "https://x/013.mp3",
        timestamps: [
          {
            verse_key: "13:1",
            timestamp_from: 0,
            timestamp_to: 35210,
            segments: [
              [1, 0, 5940],
              [2, 5940, 33805],
            ],
          },
          {
            verse_key: "13:2",
            timestamp_from: 0,
            timestamp_to: 35210,
            segments: [
              [1, 35210, 36130],
              [2, 36130, 63395],
            ],
          },
          {
            verse_key: "13:3",
            timestamp_from: 35210,
            timestamp_to: 63761,
            segments: [[1, 35210, 36375]],
          },
          {
            verse_key: "13:4",
            timestamp_from: 63762,
            timestamp_to: 101995,
            segments: [[1, 63762, 70000]],
          },
        ],
      },
    });
    expect(audio.map((a) => [a.verseKey, a.startMs, a.endMs])).toEqual([
      ["13:1", 0, 35210],
      ["13:2", 35210, 63395],
      ["13:4", 63762, 101995],
    ]);
    // Every ayah starts after the one before it, so playback never jumps backwards.
    audio
      .slice(1)
      .forEach((a, i) =>
        expect(a.startMs!).toBeGreaterThanOrEqual(audio[i]!.endMs! - 500),
      );
  });

  it("trims a word that reaches back before its ayah and drops zero-length and stray words", () => {
    const [ayah] = parseChapterAudio({
      audio_file: {
        audio_url: "https://x/012.mp3",
        timestamps: [
          {
            verse_key: "12:53",
            timestamp_from: 1034790,
            timestamp_to: 1058930,
            segments: [
              [1, 1020230, 1037752],
              [2, 1037752, 1037752],
              [3, 1038695, 1040050],
              [4, 2000000, 2000500],
              [5, 1040050],
            ],
          },
        ],
      },
    });
    expect(ayah!.segments).toEqual([
      { position: 1, startMs: 1034790, endMs: 1037752 },
      { position: 3, startMs: 1038695, endMs: 1040050 },
    ]);
  });
});

describe("parseDailyPortion", () => {
  it("defaults an empty payload", () => {
    const w = parseDailyPortion({});
    expect(w.portion).toBeNull();
    expect(w.settings).toBeNull();
    expect(w.streak).toEqual({
      current: 0,
      longest: 0,
      graceAvailable: true,
      graceUsedOn: null,
    });
    expect(parseDailyPortion("junk").portion).toBeNull();
  });

  it("parses a portion", () => {
    const w = parseDailyPortion({
      settings: { unit: "pages", amount: 2 },
      portion: {
        from: "1:1",
        to: "1:3",
        keys: ["1:1", "1:2", "1:3"],
        total: 3,
        done: ["1:1"],
        remaining: 2,
      },
      portion_error: "content_unavailable",
    });
    expect(w.settings).toMatchObject({
      unit: "pages",
      amount: 2,
      timezone: "Africa/Lagos",
    });
    expect(w.portion?.remaining).toBe(2);
    expect(w.portionError).toBe("content_unavailable");
  });
});

describe("parseDailyPortion adhkar", () => {
  it("defaults to off and not done when the server says nothing", () => {
    const w = parseDailyPortion({ settings: { unit: "pages", amount: 2 }, today: {} });
    expect(w.settings?.includeAdhkar).toBe(false);
    expect(w.today.adhkarMorning).toBe(false);
    expect(w.today.adhkarEvening).toBe(false);
  });

  it("reads include_adhkar and the two day marks", () => {
    const w = parseDailyPortion({
      settings: { include_adhkar: true },
      today: { adhkar_morning: true, adhkar_evening: false },
    });
    expect(w.settings?.includeAdhkar).toBe(true);
    expect(w.today.adhkarMorning).toBe(true);
    expect(w.today.adhkarEvening).toBe(false);
  });

  it("ignores values that are not booleans", () => {
    const w = parseDailyPortion({ settings: { include_adhkar: "yes" }, today: { adhkar_morning: 1 } });
    expect(w.settings?.includeAdhkar).toBe(false);
    expect(w.today.adhkarMorning).toBe(false);
  });
});

describe("parseDailyPortion ways", () => {
  const slice = (keys: string[], done: string[] = []) => ({
    from: keys[0],
    to: keys[keys.length - 1],
    keys,
    total: keys.length,
    done,
    remaining: keys.length - done.length,
  });

  it("defaults an old server response to the read way", () => {
    const w = parseDailyPortion({
      settings: { unit: "ayahs", amount: 5 },
      today: { date: "2026-12-20", amount_done: 0, completed: false },
    });
    expect(w.settings).toMatchObject({
      ways: "read",
      memorizeUnit: null,
      memorizeAmount: null,
      memorizeStartPosition: null,
    });
    expect(w.memorize).toBeNull();
    expect(w.today.completedBy).toBeNull();
    expect(w.today.memorizeDone).toBe(0);
  });

  it("treats an old completed day as completed by reading", () => {
    const w = parseDailyPortion({ today: { completed: true } });
    expect(w.today.completedBy).toBe("read");
  });

  it("parses ways, the memorize settings and the memorize slice", () => {
    const w = parseDailyPortion({
      settings: {
        unit: "juz",
        amount: 2,
        ways: "either",
        memorize_unit: "pages",
        memorize_amount: 1,
        memorize_start_position: "78:1",
      },
      today: { completed: true, completed_by: "memorize", memorize_done: 3 },
      portion: slice(["1:1", "1:2"]),
      memorize: slice(["78:1", "78:2", "78:3"], ["78:1"]),
    });
    expect(w.settings).toMatchObject({
      unit: "juz",
      ways: "either",
      memorizeUnit: "pages",
      memorizeAmount: 1,
      memorizeStartPosition: "78:1",
    });
    expect(w.today).toMatchObject({ completedBy: "memorize", memorizeDone: 3 });
    expect(w.memorize).toMatchObject({ total: 3, remaining: 2, done: ["78:1"] });
  });

  it("falls back safely on unknown values", () => {
    const w = parseDailyPortion({
      settings: { unit: "weeks", amount: 2, ways: "both", memorize_unit: "juz", memorize_amount: 2 },
      today: { completed: false, completed_by: "teleport" },
    });
    expect(w.settings).toMatchObject({ unit: "ayahs", ways: "read", memorizeUnit: null });
    expect(w.today.completedBy).toBeNull();
  });
});

describe("parseVerse", () => {
  const fixture = {
    id: 1001,
    verse_key: "1:1",
    verse_number: 1,
    text_uthmani: "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
    page_number: 1,
    juz_number: 1,
    words: [
      {
        position: 1,
        char_type_name: "word",
        text_uthmani: "بِسْمِ",
        translation: { text: "In (the) name", language_name: "english" },
        transliteration: { text: "bismi", language_name: "english" },
        audio_url: "https://audio.test/wbw/1-1-1.mp3",
        page_number: 1,
        line_number: 2,
        location: "1:1:1",
      },
      {
        position: 2,
        char_type_name: "end",
        text_uthmani: "١",
        translation: { text: "(1)", language_name: "english" },
        transliteration: { text: "", language_name: "english" },
        page_number: 1,
        line_number: 2,
        location: "1:1:2",
      },
    ],
    translations: [
      {
        resource_id: 20,
        text: "In the name of Allah",
        resource_name: "Saheeh International",
      },
    ],
  };

  it("keeps word order, char types and text exactly", () => {
    const v = parseVerse(fixture);
    expect(v.words.map((w) => w.position)).toEqual([1, 2]);
    expect(v.words.map((w) => w.charType)).toEqual(["word", "end"]);
    expect(v.words[0].textUthmani).toBe("بِسْمِ");
    expect(v.words[1].audioUrl).toBeNull();
    expect(v.textUthmani).toBe(fixture.text_uthmani);
    expect(v.translations[0]).toEqual({
      resourceId: 20,
      text: "In the name of Allah",
      resourceName: "Saheeh International",
    });
  });

  it("numbers word audio by the word location even if a cached response has the skewed file", () => {
    const w = parseWord({
      position: 5,
      char_type_name: "word",
      location: "2:2:5",
      audio_url: "https://verses.quran.com/wbw/002_002_006.mp3",
    });
    expect(w.audioUrl).toBe("https://verses.quran.com/wbw/002_002_005.mp3");
  });

  it("builds the word file from the location when the url has no file name (36:52:7)", () => {
    const w = parseWord({
      char_type_name: "word",
      location: "36:52:7",
      audio_url: "https://verses.quran.com/",
    });
    expect(w.audioUrl).toBe("https://verses.quran.com/wbw/036_052_007.mp3");
  });

  it("preserves QCF V2 glyph code and v2_page byte-for-byte without touching textUthmani", () => {
    const w = parseWord({
      position: 1,
      char_type_name: "word",
      text_uthmani: "بِسْمِ",
      code_v2: "ﱁ",
      v2_page: 1,
      page_number: 1,
      line_number: 2,
      location: "1:1:1",
    });
    expect(w.textUthmani).toBe("بِسْمِ");
    expect(w.codeV2).toBe("ﱁ");
    expect(w.v2Page).toBe(1);
  });

  it("parses pagination with defaults", () => {
    const p = parseVersePage({
      verses: [fixture],
      pagination: { current_page: 1, next_page: 2, total_pages: 3 },
    });
    expect(p.verses).toHaveLength(1);
    expect(p.pagination).toEqual({
      currentPage: 1,
      nextPage: 2,
      totalPages: 3,
    });
    expect(parseVersePage({}).pagination).toEqual({
      currentPage: 1,
      nextPage: null,
      totalPages: 1,
    });
  });
});

describe("parseMe", () => {
  it("puts the adult own profile first and maps nickname to displayName", () => {
    const me = parseMe({
      learners: [
        {
          id: "k",
          kind: "child",
          nickname: "Sara",
          age_band: "under_13",
          child_mode: true,
          avatar_key: "owl",
        },
        {
          id: "a",
          kind: "self",
          nickname: "Omar",
          age_band: "18_plus",
          level: "memorizing",
          goal: "memorize",
        },
      ],
    });
    expect(me.learners.map((l) => l.id)).toEqual(["a", "k"]);
    expect(me.learners[0]).toMatchObject({
      displayName: "Omar",
      level: "memorizing",
      goal: "memorize",
      childMode: false,
      avatarKey: null,
    });
    expect(me.learners[1]).toMatchObject({
      ageBand: "under_13",
      childMode: true,
      avatarKey: "owl",
    });
  });

  it("defaults an empty payload", () => {
    expect(parseMe(undefined)).toEqual({
      account: null,
      learners: [],
      consent: "none",
      email: null,
    });
  });
});

describe("parseHifzSummary", () => {
  it("totals memorized ayahs", () => {
    const s = parseHifzSummary({
      chapters: [
        { chapter: 1, learning: 1, memorized: 4 },
        { chapter: 2, learning: 0, memorized: 6 },
      ],
      juzs: [{ juz: 1, learning: 1, memorized: 10 }],
    });
    expect(s.memorized).toBe(10);
    expect(s.chapters[2].memorized).toBe(6);
    expect(s.juzs[1].key).toBe(1);
  });
});

describe("parseWord script text", () => {
  it("keeps the script spellings beside the Uthmani one", () => {
    const w = parseWord({
      position: 1,
      char_type_name: "word",
      text_uthmani: "بِسْمِ",
      text_uthmani_tajweed: "<rule class=ham_wasl>ٱ</rule>للَّهِ",
      text_imlaei: "بِسْمِ",
      text_indopak: "بِسۡمِ",
      location: "1:1:1",
    });
    expect(w.textUthmani).toBe("بِسْمِ");
    expect(w.textImlaei).toBe("بِسْمِ");
    expect(w.textIndopak).toBe("بِسۡمِ");
    expect(w.textTajweed).toBe("<rule class=ham_wasl>ٱ</rule>للَّهِ");
  });

  it("falls back to the Uthmani spelling when a script text is absent", () => {
    expect(parseWord({ position: 1, text_uthmani: "بِسْمِ" }).textImlaei).toBe(
      "بِسْمِ",
    );
    expect(parseWord({ position: 1, text_uthmani: "بِسْمِ" }).textIndopak).toBe(
      "بِسْمِ",
    );
    expect(parseWord({}).textImlaei).toBe("");
    expect(parseWord({}).textIndopak).toBe("");
  });

  // quran.com web puts these four words one line too early (2:181:5 on 14, 8:6:10 on 11,
  // 29:33:11 on 5, 36:52:10 on 12). Measured against the QCF V2 page fonts that makes the line
  // 17.1–18.2em wide while the next one is 13.3–14.1em; on the following line both are 15.5–15.8em,
  // a full printed line. The authenticated feed already has them on the following line.
  it("keeps the feed line number for the four words quran.com web places one line too early", () => {
    const feed = [
      ["2:181:5", 15],
      ["8:6:10", 12],
      ["29:33:11", 6],
      ["36:52:10", 13],
    ] as const;
    for (const [location, line] of feed) {
      expect(parseWord({ location, line_number: line }).lineNumber).toBe(line);
    }
  });

  it("moves the 84:21:7 verse-end marker onto the line of the word it closes", () => {
    // Both quran.com feeds can put it on line 13 although 84:21:6 is on 14 (reading order runs backwards).
    expect(parseWord({ location: "84:21:7", line_number: 13 }).lineNumber).toBe(
      14,
    );
    expect(parseWord({ location: "84:21:7", line_number: 14 }).lineNumber).toBe(
      14,
    );
  });

  it("leaves the feed line alone on another print, where the Madani correction does not apply", () => {
    expect(
      parseWord({ location: "84:21:7", line_number: 13 }, false).lineNumber,
    ).toBe(13);
  });

  it("keeps the feed line number for every other word", () => {
    expect(parseWord({ location: "1:1:1", line_number: 2 }).lineNumber).toBe(2);
  });
});

describe("parseHifzProfile", () => {
  it("maps the profile to camelCase and drops malformed rows", () => {
    const p = parseHifzProfile({
      since: "2026-02-09",
      days_total: 12,
      days: [
        { date: "2026-12-01", ayat: 4 },
        { date: 7, ayat: 1 },
        { date: "2026-12-02", ayat: "x" },
      ],
      chapters: [
        {
          chapter: 112,
          strength: "firm",
          memorized: 4,
          learning: 0,
          last_reviewed_at: "2026-12-01T10:00:00Z",
        },
        {
          chapter: 67,
          strength: "nonsense",
          memorized: 0,
          learning: 3,
          last_reviewed_at: null,
        },
        { strength: "firm" },
      ],
      milestones: [
        { key: "first_surah", earned_at: "2026-02-09", have: 1, need: 1 },
        { key: "al_mulk", earned_at: null, have: 9, need: 30 },
        { earned_at: null },
      ],
    });
    expect(p).toEqual({
      since: "2026-02-09",
      daysTotal: 12,
      days: { "2026-12-01": 4 },
      chapters: [
        {
          chapter: 112,
          strength: "firm",
          memorized: 4,
          learning: 0,
          lastReviewedAt: "2026-12-01T10:00:00Z",
        },
        {
          chapter: 67,
          strength: null,
          memorized: 0,
          learning: 3,
          lastReviewedAt: null,
        },
      ],
      milestones: [
        { key: "first_surah", earnedAt: "2026-02-09", have: 1, need: 1 },
        { key: "al_mulk", earnedAt: null, have: 9, need: 30 },
      ],
    });
  });

  it("gives an empty profile for junk", () => {
    expect(parseHifzProfile(null)).toEqual({
      since: null,
      daysTotal: 0,
      days: {},
      chapters: [],
      milestones: [],
    });
  });
});
