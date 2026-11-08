import { Tabs } from 'expo-router/js-tabs';
import { TabBar } from '../../src/ui/TabBar';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="today" />
      <Tabs.Screen name="read" />
      <Tabs.Screen name="memorize" />
      <Tabs.Screen name="family" />
    </Tabs>
  );
}
