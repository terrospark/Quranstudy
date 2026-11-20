import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { View } from 'react-native';
import { useReaderSettings } from '../../src/features/reader/readerSettings';
import { usePlayer } from '../../src/audio/player';
import { useJariya } from '../../src/theme/theme';
import { type as font } from '../../src/theme/type';
import { liquidGlassAvailable } from '../../src/ui/native/liquidGlass';
import { NowPlaying, NowPlayingAccessory } from '../../src/ui/NowPlaying';
import { useLayout } from '../../src/ui/primitives/useLayout';
import { SEARCH_TAB, TAB_ITEMS, getLiveTabItems } from '../../src/ui/tabs/tabItems';
import { TabletTabBar } from '../../src/ui/tabs/TabletTabBar';

/**
 * The tab shell: 3 tabs (Today, Mushaf, Hifz) plus search role.
 * Phones get the system's bar (Liquid Glass on iOS 26, Material on Android).
 * Tablets get Jariya's bottom bar: iPadOS puts the system one at the top.
 */
export default function TabsLayout() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const { isTablet } = useLayout();
  const glass = liquidGlassAvailable();
  const playing = usePlayer((s) => s.chapter != null);
  const liveTabs = getLiveTabItems();

  if (isTablet) {
    return (
      <View style={{ flex: 1 }}>
        <Tabs
          tabBar={(props) => <TabletTabBar {...props} />}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: j.bg } }}
        >
          {TAB_ITEMS.map((t) => (
            <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
          ))}
          <Tabs.Screen name={SEARCH_TAB.name} options={{ title: SEARCH_TAB.label }} />
          <Tabs.Screen name="journey" options={{ href: null }} />
          <Tabs.Screen name="settings" options={{ href: null }} />
        </Tabs>
        <NowPlaying reciterId={reciterId} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <NativeTabs
        minimizeBehavior="onScrollDown"
        tintColor={j.ink}
        labelStyle={{ fontFamily: font.uiMedium, color: j.ink }}
        indicatorColor={j.tabActive}
        backgroundColor={j.card}
        iconColor={{ default: j.muted, selected: j.ink }}
      >
        {liveTabs.map((t) => (
          <NativeTabs.Trigger key={t.name} name={t.name}>
            <NativeTabs.Trigger.Icon sf={{ default: t.sf, selected: t.sfSelected }} md={t.md} />
            <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
            {t.badge ? <NativeTabs.Trigger.Badge>{String(t.badge)}</NativeTabs.Trigger.Badge> : null}
          </NativeTabs.Trigger>
        ))}
        <NativeTabs.Trigger name={SEARCH_TAB.name} role="search">
          <NativeTabs.Trigger.Icon md={SEARCH_TAB.md} />
          <NativeTabs.Trigger.Label>{SEARCH_TAB.label}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        {glass && playing && (
          <NativeTabs.BottomAccessory>
            <NowPlayingAccessory reciterId={reciterId} />
          </NativeTabs.BottomAccessory>
        )}
      </NativeTabs>
      {!glass && <NowPlaying reciterId={reciterId} />}
    </View>
  );
}
