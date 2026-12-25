import { act, fireEvent, screen } from "@testing-library/react-native";
import { NativeTabs } from "expo-router/native-tabs";
import { renderRouter } from "expo-router/testing-library";
import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Platform, Text } from "react-native";
import { useReaderSettings } from "../../src/features/reader/readerSettings";
import { usePlayer } from "../../src/audio/player";
import { NowPlayingAccessory } from "../../src/ui/NowPlaying";
import TabsLayout from "../../app/(tabs)/_layout";
import SearchLayout from "../../app/(tabs)/search/_layout";
import { palette } from "../../src/theme/palettes";
import { useThemeSettings } from "../../src/theme/settings";
import { useAuth } from "../../src/state/auth";
import { useWelcome } from "../../src/state/welcome";

jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("../../src/api/queries", () => ({
  useChapters: () => ({ data: undefined }),
  useRecitation: () => ({ data: undefined }),
  useMe: () => ({ data: mockMe }),
}));
let mockMe: { account: { role: string } | null; learners: unknown[] } | undefined;

let mockWidth = 390;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

/** RNTL v14 cannot reach composite props, so the real NativeTabs is wrapped to record what it is given. */
const seen: (Record<string, unknown> & { children?: ReactNode })[] = [];
jest.mock("expo-router/native-tabs", () => {
  const React = jest.requireActual("react");
  const actual = jest.requireActual("expo-router/native-tabs");
  const Recording = (props: Record<string, unknown>) => {
    seen.push(props);
    return React.createElement(actual.NativeTabs, props);
  };
  return { ...actual, NativeTabs: Object.assign(Recording, actual.NativeTabs) };
});

const routes = {
  "(tabs)/_layout": TabsLayout,
  "(tabs)/today": () => <Text>Today screen</Text>,
  "(tabs)/read": () => <Text>Read screen</Text>,
  "(tabs)/learn": () => <Text>Learn screen</Text>,
  "(tabs)/journey": () => <Text>Journey screen</Text>,
  "(tabs)/memorize": () => <Text>Memorize screen</Text>,
  "(tabs)/search/_layout": SearchLayout,
  "(tabs)/search/index": () => <Text>Search screen</Text>,
  welcome: () => <Text>Welcome screen</Text>,
  setup: () => <Text>Name screen</Text>,
};

type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const kids = (n: ReactNode) =>
  Children.toArray(n).filter(isValidElement) as El[];

async function tabs() {
  const props = seen[seen.length - 1];
  expect(props).toBeDefined();
  const triggers = kids(props.children).filter(
    (c) => c.type === NativeTabs.Trigger,
  );
  return { props, triggers };
}

const part = (trigger: El, type: unknown) =>
  kids(trigger.props.children).find((c) => c.type === type);

beforeEach(() => {
  seen.length = 0;
  mockMe = undefined;
  useAuth.getState().set("out");
  useWelcome.setState({ stale: false });
  mockWidth = 390;
  Platform.OS = "ios";
  // An iPhone on iOS 26, where the system draws the bar; each case below says when it is not.
  (isLiquidGlassAvailable as jest.Mock).mockReturnValue(true);
  usePlayer.setState({ chapter: null, verseKey: null });
  useThemeSettings.setState({
    family: "paper",
    appearance: "light",
    reduceGlass: false,
  });
});

describe("a new account with no profile yet", () => {
  beforeEach(() => {
    useAuth.getState().set("in");
    mockMe = { account: null, learners: [] };
  });

  it("goes to the name form when the welcome was answered for it", async () => {
    await renderRouter(routes, { initialUrl: "/today" });
    expect(await screen.findByText("Name screen")).toBeTruthy();
  });

  it("is asked the welcome questions first when the answers on this phone are someone else's", async () => {
    useWelcome.setState({ stale: true });
    await renderRouter(routes, { initialUrl: "/today" });
    expect(await screen.findByText("Welcome screen")).toBeTruthy();
  });

  it("an account that already has a profile is never sent back to the welcome", async () => {
    useWelcome.setState({ stale: true });
    mockMe = { account: { role: "learner" }, learners: [{ id: "L1" }] };
    await renderRouter(routes, { initialUrl: "/today" });
    expect(await screen.findByText("Today screen")).toBeTruthy();
  });
});

it("shows five tabs, Search last with the search role, and hides Journey", async () => {
  await renderRouter(routes, { initialUrl: "/today" });
  const { props, triggers } = await tabs();
  const shown = triggers.filter((t) => !t.props.hidden);
  expect(shown.map((t) => t.props.name)).toEqual([
    "today",
    "read",
    "learn",
    "memorize",
    "search",
  ]);
  expect(
    triggers.filter((t) => t.props.hidden).map((t) => t.props.name),
  ).toEqual(["journey"]);
  expect(triggers.filter((t) => t.props.role === "search").map((t) => t.props.name)).toEqual(["search"]);
  expect(
    shown.map((t) => part(t, NativeTabs.Trigger.Label)?.props.children),
  ).toEqual(["Today", "Read", "Learn", "Memorize", "Search"]);
  expect(shown.slice(0, 4).map((t) => part(t, NativeTabs.Trigger.Icon)?.props)).toEqual([
    { sf: { default: "sun.max", selected: "sun.max.fill" }, md: "light_mode" },
    { sf: { default: "book", selected: "book.fill" }, md: "menu_book" },
    {
      sf: { default: "graduationcap", selected: "graduationcap.fill" },
      md: "school",
    },
    {
      sf: { default: "mic", selected: "mic.fill" },
      md: "mic",
    },
  ]);
  // The tabs shrink on scroll down even when nothing is playing.
  expect(props.minimizeBehavior).toBe("onScrollDown");
});

it("uses the system bar on iOS with Liquid Glass", async () => {
  await renderRouter(routes, { initialUrl: "/today" });
  expect(seen.length).toBeGreaterThan(0);
  expect(screen.queryByTestId("floating-tab-bar")).toBeNull();
});

it("uses the floating bar on an Android phone", async () => {
  Platform.OS = "android";
  await renderRouter(routes, { initialUrl: "/today" });
  expect(screen.getByTestId("floating-tab-bar")).toBeTruthy();
  expect(seen).toHaveLength(0);
  await fireEvent.press(screen.getByRole("tab", { name: "Memorize" }));
  expect(screen.getByText("Memorize screen")).toBeTruthy();
  expect(screen).toHavePathname("/memorize");
});

it("uses the floating bar on an iPhone without Liquid Glass", async () => {
  (isLiquidGlassAvailable as jest.Mock).mockReturnValue(false);
  await renderRouter(routes, { initialUrl: "/today" });
  expect(screen.getByTestId("floating-tab-bar")).toBeTruthy();
  expect(seen).toHaveLength(0);
});

it("uses the floating bar, solid, when glass is reduced on iOS 26", async () => {
  useThemeSettings.setState({ reduceGlass: true });
  await renderRouter(routes, { initialUrl: "/today" });
  expect(screen.getByTestId("floating-tab-bar")).toBeTruthy();
  expect(seen).toHaveLength(0);
});

it.each([
  ["/journey", "Journey screen"],
  ["/search", "Search screen"],
])("an Android phone opens %s from a link", async (url, text) => {
  Platform.OS = "android";
  await renderRouter(routes, { initialUrl: url });
  expect(await screen.findByText(text)).toBeTruthy();
});

it.each(["/journey"])("the system bar opens Today for a link to %s, without crashing", async (url) => {
  await renderRouter(routes, { initialUrl: url });
  expect(await screen.findByText("Today screen")).toBeTruthy();
});

it.each([
  ["/journey", "Journey screen"],
  ["/search", "Search screen"],
])("a tablet opens %s from a link", async (url, text) => {
  mockWidth = 1194;
  await renderRouter(routes, { initialUrl: url });
  expect(await screen.findByText(text)).toBeTruthy();
});

it("lets the tab bar shrink on scroll only while audio is playing", async () => {
  usePlayer.setState({ chapter: 2, verseKey: "2:5" });
  await renderRouter(routes, { initialUrl: "/today" });
  const { props } = await tabs();
  expect(props.minimizeBehavior).toBe("onScrollDown");
});

it("takes its colours from the tokens, in both palettes", async () => {
  const light = palette("paper", false);
  await renderRouter(routes, { initialUrl: "/today" });
  let { props } = await tabs();
  expect(props.tintColor).toBe(light.accent);
  expect(props.labelStyle).toEqual({
    fontWeight: "500",
    color: light.ink,
  });
  expect(props.indicatorColor).toBe(light.tabActive);
  expect(props.backgroundColor).toBe(light.card);
  expect(props.iconColor).toEqual({
    default: light.muted,
    selected: light.accent,
  });

  await act(async () =>
    useThemeSettings.setState({ family: "nightGold", appearance: "dark" }),
  );
  const dark = palette("nightGold", true);
  ({ props } = await tabs());
  expect(dark.accent).not.toBe(light.accent);
  expect(props.tintColor).toBe(dark.accent);
  expect(props.labelStyle).toEqual({
    fontWeight: "500",
    color: dark.ink,
  });
});

const accessory = (props: { children?: ReactNode }) =>
  kids(props.children).find((c) => c.type === NativeTabs.BottomAccessory);

it("mounts the now-playing accessory inside NativeTabs.BottomAccessory when Liquid Glass is available", async () => {
  usePlayer.setState({ chapter: 2, verseKey: "2:5" });
  await renderRouter(routes, { initialUrl: "/today" });
  expect(screen.queryByTestId("now-playing")).toBeNull();
  const { props } = await tabs();
  const bottom = accessory(props);
  expect(bottom).toBeDefined();
  expect(kids(bottom!.props.children)[0].type).toBe(NowPlayingAccessory);
  expect(kids(bottom!.props.children)[0].props.reciterId).toBe(
    useReaderSettings.getState().reciterId,
  );
});

it("floats the now-playing pill above the floating bar without Liquid Glass", async () => {
  (isLiquidGlassAvailable as jest.Mock).mockReturnValue(false);
  usePlayer.setState({ chapter: 2, verseKey: "2:5" });
  await renderRouter(routes, { initialUrl: "/today" });
  expect(seen).toHaveLength(0);
  expect(screen.getByTestId("floating-tab-bar")).toBeTruthy();
  expect(screen.getByTestId("now-playing")).toBeTruthy();
});

it("shows no accessory while nothing plays", async () => {
  (isLiquidGlassAvailable as jest.Mock).mockReturnValue(true);
  await renderRouter(routes, { initialUrl: "/today" });
  const { props } = await tabs();
  expect(accessory(props)).toBeUndefined();
});

describe("on a tablet", () => {
  it("renders the JS tabs with the tablet bar instead of NativeTabs", async () => {
    mockWidth = 1194;
    await renderRouter(routes, { initialUrl: "/today" });
    expect(screen.getByTestId("floating-tab-bar")).toBeTruthy();
    expect(seen).toHaveLength(0);
    expect(screen.getByText("Today screen")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Read" }));
    expect(screen.getByText("Read screen")).toBeTruthy();
    expect(screen).toHavePathname("/read");
    await fireEvent.press(screen.getByRole("tab", { name: "Learn" }));
    expect(screen.getByText("Learn screen")).toBeTruthy();
    expect(screen).toHavePathname("/learn");
    expect(
      screen.getAllByRole("tab").map((t) => t.props.accessibilityLabel),
    ).toEqual(["Today", "Read", "Learn", "Memorize", "Search"]);
  });

  it("floats the now-playing pill above the tablet bar, with or without Liquid Glass", async () => {
    mockWidth = 1194;
    (isLiquidGlassAvailable as jest.Mock).mockReturnValue(true);
    usePlayer.setState({ chapter: 2, verseKey: "2:5" });
    await renderRouter(routes, { initialUrl: "/today" });
    expect(screen.getByTestId("now-playing")).toBeTruthy();
  });

  it("keeps the current tab when the width crosses the tablet breakpoint", async () => {
    mockWidth = 1194;
    await renderRouter(routes, { initialUrl: "/read" });
    expect(screen.getByTestId("floating-tab-bar")).toBeTruthy();
    mockWidth = 390;
    // A theme change re-renders the layout, as a rotation or Split View would.
    await act(async () => useThemeSettings.setState({ appearance: "dark" }));
    expect(screen.queryByTestId("floating-tab-bar")).toBeNull();
    expect(seen.length).toBeGreaterThan(0);
    expect(screen.getByText("Read screen")).toBeTruthy();
    expect(screen).toHavePathname("/read");
  });
});
