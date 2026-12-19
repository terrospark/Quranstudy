import { fireEvent, render, screen } from "@testing-library/react-native";
import { copy } from "../../../copy";
import { useInterfaceLanguage } from "../../../i18n/store";
import { SourceNote } from "../DhikrPage";
import { HISN } from "../hisn.generated";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../../api/queries", () => ({
  useChapters: () => ({ data: [] }),
}));
jest.mock("../../../haptics", () => ({ haptics: { select: jest.fn() } }));
jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const speak = (account: "en" | "ar" | "ha") =>
  useInterfaceLanguage.setState({ account, byLearner: {} });
beforeEach(() => speak("en"));

describe("the source under a dhikr", () => {
  const source = {
    en: "Al-Bukhari 11/113; Muslim 4/2083",
    ar: "البخاري 11/ 113 ومسلم 4/ 2083",
  };

  it("shows the English reference in English and Hausa", async () => {
    for (const lang of ["en", "ha"] as const) {
      speak(lang);
      const { unmount } = await render(<SourceNote source={source} />);
      expect(screen.getByTestId("dhikr-source-text")).toHaveTextContent(
        source.en,
      );
      await unmount();
    }
  });

  it("shows the Arabic reference in the Arabic interface", async () => {
    speak("ar");
    await render(<SourceNote source={source} />);
    expect(screen.getByTestId("dhikr-source-text")).toHaveTextContent(
      source.ar,
    );
  });

  it("falls back to the other language when one is missing", async () => {
    speak("ar");
    await render(<SourceNote source={{ en: source.en }} />);
    expect(screen.getByTestId("dhikr-source-text")).toHaveTextContent(
      source.en,
    );
  });

  it("keeps a short reference open, with no toggle", async () => {
    await render(<SourceNote source={source} />);
    expect(
      screen.getByTestId("dhikr-source-text").props.numberOfLines,
    ).toBeUndefined();
    expect(screen.queryByTestId("dhikr-source-toggle")).toBeNull();
  });

  it("folds a long footnote and opens it on tap", async () => {
    await render(
      <SourceNote source={{ en: "Abu Dawud 4/317. ".repeat(20) }} />,
    );
    expect(screen.getByTestId("dhikr-source-text").props.numberOfLines).toBe(3);
    await fireEvent.press(screen.getByText(copy.adhkar.sourceMore));
    expect(
      screen.getByTestId("dhikr-source-text").props.numberOfLines,
    ).toBeUndefined();
    expect(screen.getByText(copy.adhkar.sourceLess)).toBeTruthy();
  });
});

describe("the bundled references", () => {
  const items = HISN.flatMap((c) => c.items);

  it("give every dhikr a reference in both languages", async () => {
    const missing = items
      .filter((it) => !it.source?.en || !it.source?.ar)
      .map((it) => it.id);
    expect(missing).toEqual([]);
  });

  it("never quote the Quran (ADR 0023)", async () => {
    const quoting = items
      .filter((it) => /[﴿﴾]/.test(`${it.source?.en}${it.source?.ar}`))
      .map((it) => it.id);
    expect(quoting).toEqual([]);
  });
});
