import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AgendaProvider, useAgenda } from '../agenda/context';
import { staffRole } from '../agenda/staff';
import { CalendarProvider } from '../calendar/context';
import { ReminderProvider } from '../reminders/context';
import { NotificationNavigation } from '../reminders/NotificationNavigation';
import { color } from '../theme';

export const unstable_settings = { initialRouteName: '(tabs)' };

export default function Root() {
  return <AgendaProvider><ReminderProvider><CalendarProvider>
    <StatusBar style="dark" /><RoleStack /><NotificationNavigation />
  </CalendarProvider></ReminderProvider></AgendaProvider>;
}

function RoleStack() {
  const { snapshot } = useAgenda();
  const role = staffRole(snapshot?.user);
  return <Stack screenOptions={{
      headerBackButtonDisplayMode: 'minimal', headerTintColor: color.ink,
      headerStyle: { backgroundColor: color.paper }, headerShadowVisible: false,
      contentStyle: { backgroundColor: color.paper },
    }}>
      <Stack.Protected guard={!role}>
        <Stack.Screen name="(tabs)" options={{ title: 'Premium Barber', headerShown: false }} />
        <Stack.Screen name="servicios" options={{ title: 'Servicios' }} />
        <Stack.Screen name="productos" options={{ title: 'Productos' }} />
        <Stack.Screen name="confirmaciones" options={{ title: 'Confirmaciones' }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'barber'}>
        <Stack.Screen name="barbero" options={{ title: 'Premium Barber' }} />
        <Stack.Screen name="presencial" options={{ title: 'Cliente presencial' }} />
        <Stack.Screen name="resultados" options={{ title: 'Mis resultados' }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'admin'}>
        <Stack.Screen name="admin" options={{ title: 'Premium Barber' }} />
        <Stack.Screen name="bloqueos" options={{ title: 'Bloqueos' }} />
        <Stack.Screen name="reportes" options={{ title: 'Reportes' }} />
      </Stack.Protected>
      <Stack.Screen name="cuenta" options={{ title: 'Iniciar sesión' }} />
      <Stack.Screen name="conexion" options={{ title: 'Conexión' }} />
      <Stack.Screen name="turno" options={{ title: 'Mi turno' }} />
    </Stack>;
}
