import { Redirect, Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { useMe } from '../../src/api/queries';
import { useSignedIn } from '../../src/state/auth';
import { useWelcome } from '../../src/state/welcome';
import { useReaderSettings } from '../../src/features/reader/readerSettings';
import { preloadMushafWidths } from '../../src/features/reader/mushafWidths';
import { mushafFace } from '../../src/features/reader/script';
import { usePlayer } from '../../src/audio/player';
import { useJariya } from '../../src/theme/theme';
import { useLiquidGlass } from '../../src/ui/native/liquidGlass';
import { NowPlaying, NowPlayingAccessory } from '../../src/ui/NowPlaying';
import { useLayout } from '../../src/ui/primitives/useLayout';
import { HIDDEN_TABS, SEARCH_TAB, TAB_ITEMS } from '../../src/ui/tabs/tabItems';
import { FloatingTabBar } from '../../src/ui/tabs/FloatingTabBar';

/**
 * Nothing on the server yet: no Learner, and no parent Account (a parent may have no child yet).
 * A child device has no Account but does have its Learner, so it never lands here.
 */
function needsProfile(me: { account: { role: string } | null; learners: unknown[] }): boolean {
  return me.learners.length === 0 && me.account?.role !== 'parent';
}

/**
 * The tab shell. An iPhone with Liquid Glass (iOS 26, glass not reduced) gets the system's bar.
 * Everything else gets Jariya's floating bar: Android, older iOS, glass reduced, and tablets
 * (iPadOS 18+ puts the system bar at the top of the window).
 */
export default function TabsLayout() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const script = useReaderSettings((s) => s.script);
  // The Mushaf width table is an asset read from disk; read the chosen face's once the tabs have
  // drawn, so the reader's first page is fitted with real widths rather than refitted when they land.
  useEffect(() => {
    const family = mushafFace(script).family;
    // React Native has requestIdleCallback; Jest's environment does not.
    if (typeof requestIdleCallback !== 'function') return;
    const id = requestIdleCallback(() => preloadMushafWidths(family));
    return () => cancelIdleCallback(id);
  }, [script]);
  const { isTablet } = useLayout();
  // Liquid Glass: the system bar, with the player as its accessory; otherwise Jariya's bar and a floating pill.
  const glass = useLiquidGlass();
  const native = Platform.OS === 'ios' && glass && !isTablet;
  const playing = usePlayer((s) => s.chapter != null);
  const signedIn = useSignedIn();
  const me = useMe();
  const stale = useWelcome((s) => s.stale);

  // Signed in but nothing on the server yet: the first sign-in still has to create the profile.
  if (signedIn && me.data && needsProfile(me.data)) {
    // Someone else answered the welcome on this phone and has since left: ask this person too.
    return <Redirect href={stale ? '/welcome?account=new' : '/setup'} />;
  }

  if (!native) {
    return (
      <View style={{ flex: 1 }}>
        <Tabs
          tabBar={(props) => <FloatingTabBar {...props} />}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: j.bg } }}
        >
          {[...TAB_ITEMS, SEARCH_TAB].map((t) => (
            <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
          ))}
          {/*
            Journey is left out of the MVP. It stays a route here, and the bar does not draw it,
            so a link still opens it. (`href: null` would drop the route, as `hidden` does below.)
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
        // The tabs shrink on scroll down and come back on scroll up, playing or not.
        minimizeBehavior="onScrollDown"
        tintColor={j.accent}
        labelStyle={{ fontWeight: '500', color: j.ink }}
        indicatorColor={j.tabActive}
        backgroundColor={j.card}
        iconColor={{ default: j.muted, selected: j.accent }}
      >
        {TAB_ITEMS.map((t) => (
          <NativeTabs.Trigger key={t.name} name={t.name}>
            <NativeTabs.Trigger.Icon sf={{ default: t.sf, selected: t.sfSelected }} md={t.md} />
            <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
        <NativeTabs.Trigger name={SEARCH_TAB.name} role="search">
          {/* No sf: iOS keeps the role's own glyph; Android needs both of these. */}
          <NativeTabs.Trigger.Icon md={SEARCH_TAB.md} />
          <NativeTabs.Trigger.Label>{SEARCH_TAB.label}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        {/* Left out of the MVP. The system bar drops a hidden route, so a link to one opens Today. */}
        {HIDDEN_TABS.map((n) => (
          <NativeTabs.Trigger key={n} name={n} hidden />
        ))}
        {playing && (
          <NativeTabs.BottomAccessory>
            <NowPlayingAccessory reciterId={reciterId} />
          </NativeTabs.BottomAccessory>
        )}
      </NativeTabs>
    </View>
  );
}
