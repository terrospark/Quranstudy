import { act, screen } from "@testing-library/react-native";
import { NativeTabs } from "expo-router/native-tabs";
import { renderRouter } from "expo-router/testing-library";
import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Text } from "react-native";
import { useReaderSettings } from "../../src/features/reader/readerSettings";
import { usePlayer } from "../../src/audio/player";
import { NowPlayingAccessory } from "../../src/ui/NowPlaying";
import TabsLayout from "../../app/(tabs)/_layout";
import { palette } from "../../src/theme/palettes";
import { useThemeSettings } from "../../src/theme/settings";
import { type as font } from "../../src/theme/type";

jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("../../src/api/queries", () => ({
  useChapters: () => ({ data: undefined }),
  useRecitation: () => ({ data: undefined }),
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
  "(tabs)/memorize": () => <Text>Memorize screen</Text>,
  "(tabs)/settings": () => <Text>Settings screen</Text>,
  "(tabs)/search/index": () => <Text>Search screen</Text>,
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
  (isLiquidGlassAvailable as jest.Mock).mockReturnValue(false);
  usePlayer.setState({ chapter: null, verseKey: null });
  useThemeSettings.setState({
    family: "sand",
    appearance: "light",
    reduceGlass: false,
  });
});

it("draws the system tab bar with five triggers and a search role", async () => {
  await renderRouter(routes, { initialUrl: "/today" });
  const { props, triggers } = await tabs();
  expect(triggers.map((t) => t.props.name)).toEqual([
    "today",
    "read",
    "memorize",
    "settings",
    "search",
  ]);
  expect(triggers[4].props.role).toBe("search");
  expect(
    triggers
      .slice(0, 4)
      .map((t) => part(t, NativeTabs.Trigger.Label)?.props.children),
  ).toEqual(["Today", "Read", "Practice", "Settings"]);
  const icons = triggers.map((t) => part(t, NativeTabs.Trigger.Icon)?.props);
  expect(icons.slice(0, 4)).toEqual([
    { sf: { default: "sun.max", selected: "sun.max.fill" }, md: "light_mode" },
    { sf: { default: "book", selected: "book.fill" }, md: "menu_book" },
    {
      sf: { default: "dumbbell", selected: "dumbbell.fill" },
      md: "fitness_center",
    },
    {
      sf: { default: "gearshape", selected: "gearshape.fill" },
      md: "settings",
    },
  ]);
  // Search keeps iOS's own glyph (no sf) but needs a Material icon and a label on Android.
  expect(icons[4]).toEqual({ md: "search" });
  expect(part(triggers[4], NativeTabs.Trigger.Label)?.props.children).toBe("Search");
  expect(props.minimizeBehavior).toBe("onScrollDown");
});

it("takes its colours from the tokens, in both palettes", async () => {
  const light = palette("sand", false);
  await renderRouter(routes, { initialUrl: "/today" });
  let { props } = await tabs();
  expect(props.tintColor).toBe(light.ink);
  expect(props.labelStyle).toEqual({
    fontFamily: font.uiMedium,
    color: light.ink,
  });
  expect(props.indicatorColor).toBe(light.tabActive);
  expect(props.backgroundColor).toBe(light.card);
  expect(props.iconColor).toEqual({
    default: light.muted,
    selected: light.ink,
  });

  await act(async () =>
    useThemeSettings.setState({ family: "nightGold", appearance: "dark" }),
  );
  const dark = palette("nightGold", true);
  ({ props } = await tabs());
  expect(dark.ink).not.toBe(light.ink);
  expect(props.tintColor).toBe(dark.ink);
  expect(props.labelStyle).toEqual({
    fontFamily: font.uiMedium,
    color: dark.ink,
  });
});

const accessory = (props: { children?: ReactNode }) =>
  kids(props.children).find((c) => c.type === NativeTabs.BottomAccessory);

it("mounts the now-playing accessory inside NativeTabs.BottomAccessory when Liquid Glass is available", async () => {
  (isLiquidGlassAvailable as jest.Mock).mockReturnValue(true);
  usePlayer.setState({ chapter: 2, verseKey: "2:5" });
  await renderRouter(routes, { initialUrl: "/today" });
  const { props } = await tabs();
  const bottom = accessory(props);
  expect(bottom).toBeDefined();
  expect(kids(bottom!.props.children)[0].type).toBe(NowPlayingAccessory);
  expect(kids(bottom!.props.children)[0].props.reciterId).toBe(
    useReaderSettings.getState().reciterId,
  );
});

it("falls back to the floating pill without Liquid Glass", async () => {
  usePlayer.setState({ chapter: 2, verseKey: "2:5" });
  await renderRouter(routes, { initialUrl: "/today" });
  const { props } = await tabs();
  expect(accessory(props)).toBeUndefined();
  expect(screen.getByTestId("now-playing")).toBeTruthy();
});

it("shows no accessory while nothing plays", async () => {
  (isLiquidGlassAvailable as jest.Mock).mockReturnValue(true);
  await renderRouter(routes, { initialUrl: "/today" });
  const { props } = await tabs();
  expect(accessory(props)).toBeUndefined();
});
