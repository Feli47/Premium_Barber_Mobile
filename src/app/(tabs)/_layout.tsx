import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color } from '../../theme';
import { Icon, type IconName } from '../../ui/Icon';

function tabIcon(name: IconName) {
  return function TabIcon({ focused }: { focused: boolean }) { return <Icon name={name} color={focused ? color.ink : color.muted} size={21} />; };
}
export default function MainTabs() {
  const { bottom } = useSafeAreaInsets();
  return <Tabs screenOptions={{
    headerShown: false, tabBarActiveTintColor: color.ink, tabBarInactiveTintColor: '#696761',
    tabBarActiveBackgroundColor: '#eeedea',
    tabBarStyle: { backgroundColor: color.white, borderTopColor: color.line, height: 64 + bottom, paddingTop: 5, paddingBottom: 7 + bottom },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
  }}>
    <Tabs.Screen name="index" options={{ title: 'Inicio', tabBarIcon: tabIcon('home') }} />
    <Tabs.Screen name="reservar" options={{ title: 'Reservar', tabBarIcon: tabIcon('calendar') }} />
    <Tabs.Screen name="mis-turnos" options={{ title: 'Mis turnos', tabBarIcon: tabIcon('list') }} />
    <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: tabIcon('user') }} />
  </Tabs>;
}
