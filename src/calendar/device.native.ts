import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CalendarAccessLevel, EntityTypes, createCalendarAsync, createEventAsync, deleteEventAsync,
  getCalendarPermissionsAsync, getCalendarsAsync, getDefaultCalendarAsync, getEventAsync,
  openEventInCalendarAsync, requestCalendarPermissionsAsync, updateEventAsync,
} from 'expo-calendar/legacy';
import { randomUUID } from 'expo-crypto';
import { Linking, Platform } from 'react-native';

import { calendarStamp, type CalendarEntry } from './plan';
import { CalendarError, readCalendarLinks, type CalendarLink, type CalendarPort } from './service';

const storageKey = (scope: string) => `@premium-barber/calendar-links-v1/${scope}`;
const calendarKey = '@premium-barber/calendar-id-v1';
const marker = (token: string) => `Referencia Premium Barber: ${token}`;
const eventData = (entry: CalendarEntry, token: string) => ({
  title: entry.title, startDate: new Date(entry.start), endDate: new Date(entry.end),
  timeZone: 'America/Montevideo', endTimeZone: 'America/Montevideo', allDay: false,
  notes: `${entry.notes}\n\n${marker(token)}`,
});

async function owned(link: CalendarLink) {
  try {
    const event = await getEventAsync(link.eventId);
    return !!event?.notes?.split('\n').includes(marker(link.token));
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'E_EVENT_NOT_FOUND' || code === 'ERR_EVENT_NOT_FOUND') return false;
    throw error;
  }
}

async function ensureCalendar() {
  const existing = await AsyncStorage.getItem(calendarKey);
  const calendars = await getCalendarsAsync(EntityTypes.EVENT);
  if (existing && calendars.some((calendar) => calendar.id === existing
    && calendar.title === 'Premium Barber' && calendar.allowsModifications)) return existing;
  const source = Platform.OS === 'ios' ? (await getDefaultCalendarAsync()).source
    : { isLocalAccount: true, name: 'Premium Barber', type: 'local' };
  const id = await createCalendarAsync({
    title: 'Premium Barber', color: '#151515', entityType: EntityTypes.EVENT,
    name: 'premium-barber', ownerAccount: 'Premium Barber', accessLevel: CalendarAccessLevel.OWNER,
    sourceId: source.id, source,
    ...(Platform.OS === 'android' ? { isVisible: true, isSynced: true, timeZone: 'America/Montevideo' } : {}),
  });
  await AsyncStorage.setItem(calendarKey, id);
  return id;
}

export const deviceCalendar: CalendarPort | null = {
  async load(scope) { return readCalendarLinks(await AsyncStorage.getItem(storageKey(scope))); },
  save(scope, links) { return AsyncStorage.setItem(storageKey(scope), JSON.stringify(links)); },
  async permission(ask) {
    const current = await getCalendarPermissionsAsync();
    if (current.granted || !ask || !current.canAskAgain) return current.granted;
    return (await requestCalendarPermissionsAsync()).granted;
  },
  async create(entry) {
    const token = randomUUID();
    const eventId = await createEventAsync(await ensureCalendar(), eventData(entry, token));
    return { key: entry.key, eventId, token, stamp: calendarStamp(entry) };
  },
  owned,
  async update(link, entry) {
    if (!await owned(link)) throw new CalendarError('changed');
    await updateEventAsync(link.eventId, eventData(entry, link.token));
  },
  async remove(link) { if (await owned(link)) await deleteEventAsync(link.eventId); },
  async open(link) {
    if (!await owned(link)) throw new CalendarError('changed');
    await openEventInCalendarAsync({ id: link.eventId });
  },
  openSettings: () => Linking.openSettings(),
};
