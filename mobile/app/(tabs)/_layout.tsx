import { NativeTabs } from 'expo-router/native-tabs';
import { View } from 'react-native';
import { copy } from '../../src/copy';
import { useReaderSettings } from '../../src/features/reader/readerSettings';
import { usePlayer } from '../../src/audio/player';
import { useJariya } from '../../src/theme/theme';
import { type as font } from '../../src/theme/type';
import { liquidGlassAvailable } from '../../src/ui/native/liquidGlass';
import { NowPlaying, NowPlayingAccessory } from '../../src/ui/NowPlaying';

/** The system's tab bar: Liquid Glass on iOS 26, Material tabs on Android. */
export default function TabsLayout() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  // Liquid Glass: the system accessory above the tab bar; otherwise a floating pill.
  const glass = liquidGlassAvailable();
  const playing = usePlayer((s) => s.chapter != null);
  return (
    <View style={{ flex: 1 }}>
      <NativeTabs
        minimizeBehavior='onScrollDown'
        tintColor={j.ink}
        labelStyle={{ fontFamily: font.uiMedium, color: j.ink }}
        indicatorColor={j.tabActive}
        backgroundColor={j.card}
        iconColor={{ default: j.muted, selected: j.ink }}
      >
        <NativeTabs.Trigger name='today'>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'sun.max', selected: 'sun.max.fill' }}
            md='light_mode'
          />
          <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name='read'>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'book', selected: 'book.fill' }}
            md='menu_book'
          />
          <NativeTabs.Trigger.Label>Read</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name='memorize'>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'dumbbell', selected: 'dumbbell.fill' }}
            md='fitness_center'
          />
          <NativeTabs.Trigger.Label>Practice</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name='settings'>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'gearshape', selected: 'gearshape.fill' }}
            md='settings'
          />
          <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name='search' role='search'>
          {/* No sf: iOS keeps the role's own glyph; Android needs both of these. */}
          <NativeTabs.Trigger.Icon md='search' />
          <NativeTabs.Trigger.Label>{copy.search}</NativeTabs.Trigger.Label>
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
