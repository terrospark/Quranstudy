import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { copy } from "../../copy";
import { haptics } from "../../haptics";
import { waitFor } from "../../test-utils/waitFor";
import { api } from "../client";
import {
  nextStatus,
  useClearTarget,
  useHifz,
  useHifzDue,
  useHifzProfile,
  useTarget,
  useVerseByKey,
  parseAyahProgress,
  targetLabel,
  useReview,
  useSaveTarget,
  useSetAyahStatus,
  type AyahProgress,
  type Target,
} from "../hifz";
import { parseHifzSummary } from "../parse";
import { useReaderSettings } from "../../features/reader/readerSettings";
import type { Chapter, HifzSummary, Verse } from "../types";

// A plain function: this file's resetAllMocks would empty a jest.fn and leave copy without a language.
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageTag: "en-US" }],
}));
jest.mock("../client", () => {
  class ApiError extends Error {
    status: number;
    code?: string;
    constructor(status: number, code?: string, message?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return { api: jest.fn(), ApiError };
});
jest.mock("../../haptics", () => ({ haptics: { warn: jest.fn() } }));
jest.mock("../supabase", () => ({}));
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const apiMock = api as jest.Mock;
let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
beforeEach(() => {
  jest.resetAllMocks();
  qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
});
afterEach(() => qc.clear());

describe("parsing", () => {
  it("parses a hifz row and defaults a missing status to memorized", () => {
    expect(
      parseAyahProgress({
        verse_key: "67:1",
        chapter: 67,
        juz: 29,
        next_review_on: "2026-11-10",
      }),
    ).toEqual({
      verseKey: "67:1",
      chapter: 67,
      juz: 29,
      status: "memorized",
      nextReviewOn: "2026-11-10",
    });
    expect(
      parseAyahProgress({
        verse_key: "1:1",
        chapter: 1,
        juz: 1,
        status: "learning",
      }).status,
    ).toBe("learning");
  });

  it("parses the summary with learning and memorized totals", () => {
    const s = parseHifzSummary({
      chapters: [
        {
          chapter: 1,
          learning: 2,
          memorized: 5,
          last_reviewed_at: "2026-11-01T00:00:00Z",
        },
        { chapter: 2, learning: 1, memorized: 0 },
      ],
      juzs: [{ juz: 1, learning: 3, memorized: 5 }],
    });
    expect(s.memorized).toBe(5);
    expect(s.learning).toBe(3);
    expect(s.chapters[1].lastReviewedAt).toBe("2026-11-01T00:00:00Z");
    expect(s.juzs[1].memorized).toBe(5);
  });
});

describe("helpers", () => {
  const chapters = [
    { id: 67, nameSimple: "Al-Mulk" },
    { id: 114, nameSimple: "An-Nas" },
  ] as Chapter[];
  const surahs: Target = {
    scope: "surahs",
    juz: null,
    fromChapter: 67,
    toChapter: 114,
    weeklyPace: null,
  };

  it("labels a juz target", () => {
    expect(
      targetLabel(
        {
          ...surahs,
          scope: "juz",
          juz: 30,
          fromChapter: null,
          toChapter: null,
        },
        chapters,
      ),
    ).toBe(copy.targetJuz(30));
  });
  it("labels a surah range with names", () => {
    expect(targetLabel(surahs, chapters)).toBe(
      copy.targetSurahs("Al-Mulk", "An-Nas"),
    );
  });
  it("labels a single surah by its name", () => {
    expect(targetLabel({ ...surahs, toChapter: 67 }, chapters)).toBe(
      copy.targetSurah("Al-Mulk"),
    );
  });
  it("falls back to numbers while names are not loaded", () => {
    expect(targetLabel(surahs, [])).toBe(
      copy.targetSurahs(copy.surahNumber(67), copy.surahNumber(114)),
    );
  });
  it("cycles statuses", () => {
    expect(nextStatus("new")).toBe("learning");
    expect(nextStatus("learning")).toBe("memorized");
    expect(nextStatus("memorized")).toBe("new");
  });
});

describe("useSetAyahStatus", () => {
  const list: AyahProgress[] = [
    {
      verseKey: "67:1",
      chapter: 67,
      juz: 29,
      status: "new",
      nextReviewOn: null,
    },
  ];
  const summary: HifzSummary = {
    memorized: 0,
    learning: 0,
    chapters: {},
    juzs: {},
  };

  it("updates optimistically and posts the Flutter body", async () => {
    qc.setQueryData(["hifz", "L"], list);
    qc.setQueryData(["hifz-summary", "L"], summary);
    let release: () => void = () => {};
    apiMock.mockReturnValue(new Promise<void>((r) => (release = r)));
    const { result } = await renderHook(() => useSetAyahStatus("L"), {
      wrapper,
    });
    await act(async () => {
      result.current.mutate({
        status: "learning",
        items: [{ verseKey: "67:1", juz: 29 }],
      });
    });
    await waitFor(() =>
      expect(qc.getQueryData<AyahProgress[]>(["hifz", "L"])?.[0].status).toBe(
        "learning",
      ),
    );
    expect(qc.getQueryData<HifzSummary>(["hifz-summary", "L"])?.learning).toBe(
      1,
    );
    const [path, init] = apiMock.mock.calls[0];
    expect(path).toBe("/v1/learners/L/hifz");
    expect(init.method).toBe("POST");
    expect(init.body).toEqual({
      status: "learning",
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      items: [{ verse_key: "67:1", juz: 29 }],
    });
    await act(async () => release());
  });

  it("rolls back and warns on error", async () => {
    qc.setQueryData(["hifz", "L"], list);
    qc.setQueryData(["hifz-summary", "L"], summary);
    apiMock.mockRejectedValue(new Error("boom"));
    const { result } = await renderHook(() => useSetAyahStatus("L"), {
      wrapper,
    });
    await act(async () => {
      result.current.mutate({
        status: "memorized",
        items: [{ verseKey: "67:1", juz: 29 }],
      });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(qc.getQueryData<AyahProgress[]>(["hifz", "L"])).toEqual(list);
    expect(qc.getQueryData(["hifz-summary", "L"])).toEqual(summary);
    expect(haptics.warn).toHaveBeenCalled();
  });

  it("refreshes the due list too once settled, so the due count follows a tap", async () => {
    apiMock.mockResolvedValue({});
    const spy = jest.spyOn(qc, "invalidateQueries");
    const { result } = await renderHook(() => useSetAyahStatus("L"), {
      wrapper,
    });
    await act(async () => {
      result.current.mutate({
        status: "new",
        items: [{ verseKey: "67:1", juz: 29 }],
      });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const keys = spy.mock.calls.map(
      (c) => (c[0] as { queryKey: unknown[] }).queryKey,
    );
    expect(keys).toEqual(expect.arrayContaining([["hifz-due", "L"]]));
    // The reminder due counts live under reviews-due, so a tap refreshes them too.
    expect(keys).toEqual(expect.arrayContaining([["reviews-due", "L"]]));
    expect(keys).toEqual(expect.arrayContaining([["hifz-profile", "L"]]));
  });
});

describe("useReview", () => {
  it("sends result hard with the local date and invalidates due and summary", async () => {
    apiMock.mockResolvedValue({});
    const spy = jest.spyOn(qc, "invalidateQueries");
    const { result } = await renderHook(() => useReview("L"), { wrapper });
    await act(async () => {
      result.current.mutate({ verseKey: "67:1", good: false });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const [path, init] = apiMock.mock.calls[0];
    expect(path).toBe("/v1/learners/L/hifz/67:1/review");
    expect(init.body).toEqual({
      result: "hard",
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      request_id: expect.stringMatching(/^[0-9a-f-]{36}$/i),
    });
    const keys = spy.mock.calls.map(
      (c) => (c[0] as { queryKey: unknown[] }).queryKey[0],
    );
    expect(keys).toEqual(
      expect.arrayContaining([
        "hifz-due",
        "hifz-summary",
        "reviews-due",
        "hifz-profile",
      ]),
    );
  });

  it("sends a request_id the caller supplies, and makes a fresh one otherwise", async () => {
    apiMock.mockResolvedValue({});
    const { result } = await renderHook(() => useReview("L"), { wrapper });
    const id = "11111111-1111-4111-8111-111111111111";
    await act(async () => {
      await result.current.mutateAsync({
        verseKey: "67:1",
        good: true,
        requestId: id,
      });
      await result.current.mutateAsync({
        verseKey: "67:1",
        good: true,
        requestId: id,
      });
      await result.current.mutateAsync({ verseKey: "67:2", good: true });
      await result.current.mutateAsync({ verseKey: "67:2", good: true });
    });
    const ids = apiMock.mock.calls.map((c) => c[1].body.request_id);
    expect(ids.slice(0, 2)).toEqual([id, id]);
    expect(ids[2]).not.toBe(ids[3]);
  });
});

describe("useSaveTarget", () => {
  it("sends the snake_case body and caches the answer", async () => {
    apiMock.mockResolvedValue({
      target: {
        scope: "surahs",
        juz: null,
        from_chapter: 67,
        to_chapter: 114,
        weekly_pace: 5,
      },
      progress: {
        total: 100,
        memorized: 10,
        this_week: 2,
        pace_status: "behind",
      },
    });
    const { result } = await renderHook(() => useSaveTarget("L"), { wrapper });
    await act(async () => {
      result.current.mutate({
        scope: "surahs",
        juz: null,
        fromChapter: 67,
        toChapter: 114,
        weeklyPace: 5,
      });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const [path, init] = apiMock.mock.calls[0];
    expect(path).toBe("/v1/learners/L/hifz/target");
    expect(init).toEqual({
      method: "PUT",
      body: {
        scope: "surahs",
        from_chapter: 67,
        to_chapter: 114,
        weekly_pace: 5,
      },
    });
    expect(result.current.data?.progress).toEqual({
      total: 100,
      memorized: 10,
      thisWeek: 2,
      paceStatus: "behind",
    });
  });

  it("surfaces a 400 as an ApiError with the server message", async () => {
    const { ApiError } = jest.requireMock("../client");
    apiMock.mockRejectedValue(
      new ApiError(
        400,
        "bad_request",
        "from_chapter must not exceed to_chapter",
      ),
    );
    const { result } = await renderHook(() => useSaveTarget("L"), { wrapper });
    await act(async () => {
      result.current.mutate({
        scope: "surahs",
        juz: null,
        fromChapter: 9,
        toChapter: 3,
        weeklyPace: null,
      });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error?.message).toBe(
      "from_chapter must not exceed to_chapter",
    );
    expect((result.current.error as unknown as { status: number }).status).toBe(
      400,
    );
  });
});

describe("useVerseByKey", () => {
  it("fetches the single-verse path with the reader translation", async () => {
    apiMock.mockResolvedValue({
      verse: { verse_key: "67:1", text_uthmani: "x" },
    });
    const { result } = await renderHook(() => useVerseByKey("67:1"), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data?.verseKey).toBe("67:1"));
    const tid = useReaderSettings.getState().translationId;
    expect(apiMock).toHaveBeenCalledTimes(1);
    expect(apiMock.mock.calls[0][0]).toBe(
      `/v1/content/verses/67:1?language=en&translations=${tid}`,
    );
  });

  it("uses the cached chapter without fetching", async () => {
    const tid = useReaderSettings.getState().translationId;
    qc.setQueryData(["verses", 67, tid], [
      { verseKey: "67:1" },
      { verseKey: "67:2" },
    ] as Verse[]);
    const { result } = await renderHook(() => useVerseByKey("67:2"), {
      wrapper,
    });
    expect(result.current.data?.verseKey).toBe("67:2");
    expect(apiMock).not.toHaveBeenCalled();
  });

  it("does nothing without a key", async () => {
    await renderHook(() => useVerseByKey(null), { wrapper });
    expect(apiMock).not.toHaveBeenCalled();
  });
});

describe("useSetAyahStatus races", () => {
  it("ends on server state when the first of two quick taps fails", async () => {
    const row = (status: string) => ({
      verse_key: "67:1",
      chapter: 67,
      juz: 29,
      status,
    });
    qc.setQueryData(["hifz", "L"], [parseAyahProgress(row("new"))]);
    qc.setQueryData(["hifz-summary", "L"], {
      memorized: 0,
      learning: 0,
      chapters: {},
      juzs: {},
    });
    let failFirst: (e: Error) => void = () => {};
    let serverStatus = "new";
    let call = 0;
    apiMock.mockImplementation(
      (path: string, init?: { method?: string; body?: { status: string } }) => {
        if (init?.method === "POST") {
          call++;
          if (call === 1) return new Promise((_, r) => (failFirst = r));
          serverStatus = init.body!.status;
          return Promise.resolve({});
        }
        if (path.endsWith("/hifz"))
          return Promise.resolve({ ayahs: [row(serverStatus)] });
        if (path.endsWith("/summary"))
          return Promise.resolve({ chapters: [], juzs: [] });
        return Promise.resolve({});
      },
    );
    const { result: list } = await renderHook(() => useHifz("L"), { wrapper });
    const { result } = await renderHook(() => useSetAyahStatus("L"), {
      wrapper,
    });
    await act(async () => {
      result.current.mutate({
        status: "learning",
        items: [{ verseKey: "67:1", juz: 29 }],
      });
    });
    await act(async () => {
      result.current.mutate({
        status: "memorized",
        items: [{ verseKey: "67:1", juz: 29 }],
      });
    });
    await act(async () => failFirst(new Error("boom")));
    await waitFor(() => expect(qc.isMutating()).toBe(0));
    await waitFor(() =>
      expect(list.current.data?.[0].status).toBe("memorized"),
    );
  });
});

describe("list and due queries", () => {
  it("useHifz parses ayahs", async () => {
    apiMock.mockResolvedValue({
      ayahs: [{ verse_key: "1:1", chapter: 1, juz: 1, status: "learning" }],
    });
    const { result } = await renderHook(() => useHifz("L"), { wrapper });
    await waitFor(() =>
      expect(result.current.data?.[0].status).toBe("learning"),
    );
    expect(apiMock.mock.calls[0][0]).toBe("/v1/learners/L/hifz");
  });

  it("useHifzDue sends the local date and defaults status to memorized", async () => {
    apiMock.mockResolvedValue({
      due: [
        { verse_key: "1:2", chapter: 1, juz: 1, next_review_on: "2026-11-09" },
      ],
    });
    const { result } = await renderHook(() => useHifzDue("L"), { wrapper });
    await waitFor(() =>
      expect(result.current.data?.[0].status).toBe("memorized"),
    );
    expect(apiMock.mock.calls[0][0]).toMatch(
      /^\/v1\/learners\/L\/hifz\/due\?date=\d{4}-\d{2}-\d{2}$/,
    );
  });
});

describe("targets", () => {
  it("useTarget gives a null target", async () => {
    apiMock.mockResolvedValue({ target: null });
    const { result } = await renderHook(() => useTarget("L"), { wrapper });
    await waitFor(() =>
      expect(result.current.data).toEqual({ target: null, progress: null }),
    );
  });

  it("useClearTarget deletes and clears the cached target", async () => {
    apiMock.mockResolvedValue(undefined);
    qc.setQueryData(["hifz-target", "L"], {
      target: {
        scope: "juz",
        juz: 30,
        fromChapter: null,
        toChapter: null,
        weeklyPace: null,
      },
      progress: null,
    });
    const { result } = await renderHook(() => useClearTarget("L"), { wrapper });
    await act(async () => {
      result.current.mutate();
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiMock).toHaveBeenCalledWith("/v1/learners/L/hifz/target", {
      method: "DELETE",
    });
    expect(qc.getQueryData(["hifz-target", "L"])).toEqual({
      target: null,
      progress: null,
    });
  });
});

describe("useHifzProfile", () => {
  const month = {
    title: "Jumada II 1448",
    hijri: true,
    from: "2026-11-12",
    to: "2026-12-10",
    leading: 5,
    days: [],
  };

  it("fetches the month range with the local date", async () => {
    apiMock.mockResolvedValue({
      since: "2026-02-09",
      days_total: 3,
      days: [],
      chapters: [],
      milestones: [],
    });
    const { result } = await renderHook(() => useHifzProfile("L", month), {
      wrapper,
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiMock.mock.calls[0][0]).toMatch(
      /^\/v1\/learners\/L\/hifz\/profile\?date=\d{4}-\d{2}-\d{2}&from=2026-11-12&to=2026-12-10$/,
    );
    expect(result.current.data?.daysTotal).toBe(3);
  });

  it("waits for a learner and a month", async () => {
    await renderHook(() => useHifzProfile(null, month), { wrapper });
    await renderHook(() => useHifzProfile("L", null), { wrapper });
    expect(apiMock).not.toHaveBeenCalled();
  });
});
