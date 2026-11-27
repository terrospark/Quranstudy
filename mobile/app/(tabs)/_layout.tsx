import { Redirect, Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { View } from 'react-native';
import { useMe } from '../../src/api/queries';
import { useSignedIn } from '../../src/state/auth';
import { useReaderSettings } from '../../src/features/reader/readerSettings';
import { usePlayer } from '../../src/audio/player';
import { useJariya } from '../../src/theme/theme';
import { liquidGlassAvailable } from '../../src/ui/native/liquidGlass';
import { NowPlaying, NowPlayingAccessory } from '../../src/ui/NowPlaying';
import { useLayout } from '../../src/ui/primitives/useLayout';
import { HIDDEN_TABS, TAB_ITEMS } from '../../src/ui/tabs/tabItems';
import { TabletTabBar } from '../../src/ui/tabs/TabletTabBar';

/**
 * Nothing on the server yet: no Learner, and no parent Account (a parent may have no child yet).
 * A child device has no Account but does have its Learner, so it never lands here.
 */
function needsProfile(me: { account: { role: string } | null; learners: unknown[] }): boolean {
  return me.learners.length === 0 && me.account?.role !== 'parent';
}

/**
 * The tab shell. Phones get the system's bar (Liquid Glass on iOS 26, Material on Android).
 * Tablets get Jariya's bottom bar: iPadOS 18+ puts the system one at the top of the window.
 */
export default function TabsLayout() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const { isTablet } = useLayout();
  // Liquid Glass: the system accessory above the tab bar; otherwise a floating pill.
  const glass = liquidGlassAvailable();
  const playing = usePlayer((s) => s.chapter != null);
  const signedIn = useSignedIn();
  const me = useMe();

  // Signed in but nothing on the server yet: the first sign-in still has to create the profile.
  if (signedIn && me.data && needsProfile(me.data)) return <Redirect href="/setup" />;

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
          {/*
            Journey and Search are left out of the MVP. They stay routes here, and the bar draws only
            TAB_ITEMS, so a link still opens them. (`href: null` would drop the route, as `hidden` does below.)
          */}
          {HIDDEN_TABS.map((n) => (
            <Tabs.Screen key={n} name={n} />
          ))}
        </Tabs>
        <NowPlaying reciterId={reciterId} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <NativeTabs
        // The tabs stay put while reading a page; they only shrink to make room for the player.
        minimizeBehavior={playing ? 'onScrollDown' : 'never'}
        tintColor={j.ink}
        labelStyle={{ fontWeight: '500', color: j.ink }}
        indicatorColor={j.tabActive}
        backgroundColor={j.card}
        iconColor={{ default: j.muted, selected: j.ink }}
      >
        {TAB_ITEMS.map((t) => (
          <NativeTabs.Trigger key={t.name} name={t.name}>
            <NativeTabs.Trigger.Icon sf={{ default: t.sf, selected: t.sfSelected }} md={t.md} />
            <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
        {/* Left out of the MVP. The system bar drops a hidden route, so a link to one opens Today. */}
        {HIDDEN_TABS.map((n) => (
          <NativeTabs.Trigger key={n} name={n} hidden />
        ))}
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
