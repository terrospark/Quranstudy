import { Stack } from "expo-router";
import { useJariya } from "../../../src/theme/theme";
import { type as font } from "../../../src/theme/type";

/** The Search tab's own stack: a large system title with a search field under it. */
export default function SearchLayout() {
  const j = useJariya();
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        headerTransparent: true,
        headerBlurEffect: "regular",
        headerTintColor: j.ink,
        headerLargeTitleStyle: { fontFamily: font.display, color: j.ink },
        headerTitleStyle: { fontFamily: font.uiSemiBold, color: j.ink },
        contentStyle: { backgroundColor: j.bg },
      }}
    />
  );
}
