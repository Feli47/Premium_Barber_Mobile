import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AndroidImportance, IosAuthorizationStatus, SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync, getAllScheduledNotificationsAsync, getPermissionsAsync,
  requestPermissionsAsync, scheduleNotificationAsync, setNotificationChannelAsync,
  type NotificationPermissionsStatus,
} from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { readReminder, type ReminderDriver } from './scheduler';

const channel = 'turnos-premium-barber';
const preferenceKey = (scope: string) => `@premium-barber/recordatorios/${scope}`;

function permissions(response: NotificationPermissionsStatus) {
  const ios = response.ios?.status;
  return {
    granted: ios === undefined ? response.granted : ios === IosAuthorizationStatus.AUTHORIZED
      || ios === IosAuthorizationStatus.PROVISIONAL || ios === IosAuthorizationStatus.EPHEMERAL,
    canAskAgain: response.canAskAgain,
  };
}

async function ensureChannel() {
  if (Platform.OS === 'android')
    await setNotificationChannelAsync(channel, {
      name: 'Recordatorios de turnos',
      importance: AndroidImportance.HIGH,
      sound: 'default',
    });
}

export const deviceReminders: ReminderDriver | null = {
  async preference(scope) { return (await AsyncStorage.getItem(preferenceKey(scope))) === 'on'; },
  savePreference(scope, enabled) {
    return enabled ? AsyncStorage.setItem(preferenceKey(scope), 'on') : AsyncStorage.removeItem(preferenceKey(scope));
  },
  async permission() { return permissions(await getPermissionsAsync()); },
  async requestPermission() {
    await ensureChannel();
    const current = permissions(await getPermissionsAsync());
    if (current.granted || !current.canAskAgain) return current;
    return permissions(await requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true },
    }));
  },
  openSettings: () => Linking.openSettings(),
  async list() {
    return (await getAllScheduledNotificationsAsync()).flatMap(({ identifier, content }) => {
      const reminder = readReminder(content.data);
      return reminder ? [{ ...reminder, identifier, title: content.title ?? '', body: content.body ?? '' }] : [];
    });
  },
  async schedule(reminder) {
    if (reminder.at <= Date.now()) return;

    await ensureChannel();
    await scheduleNotificationAsync({
      content: {
        title: reminder.title, body: reminder.body, sound: 'default',
        data: {
          source: 'premium-barber-local-reminder-v1',
          scope: reminder.scope, kind: reminder.kind, key: reminder.key, at: reminder.at,
          ...(reminder.appointmentId ? { appointmentId: reminder.appointmentId } : {}),
        },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: new Date(reminder.at),
        ...(Platform.OS === 'android' ? { channelId: channel } : {}),
      },
    });
  },
  cancel: (identifier) => cancelScheduledNotificationAsync(identifier),
};
