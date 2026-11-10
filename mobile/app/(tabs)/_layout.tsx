import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { useReaderSettings } from '../../src/features/reader/readerSettings';
import { NowPlaying } from '../../src/ui/NowPlaying';
import { TabBar } from '../../src/ui/TabBar';

export default function TabsLayout() {
  const reciterId = useReaderSettings((s) => s.reciterId);
  return (
    <View style={{ flex: 1 }}>
      <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
        <Tabs.Screen name="today" />
        <Tabs.Screen name="read" />
        <Tabs.Screen name="memorize" />
        <Tabs.Screen name="settings" />
      </Tabs>
      <NowPlaying reciterId={reciterId} />
    </View>
  );
}
