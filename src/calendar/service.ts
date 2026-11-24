import { ownAppointments } from '../agenda/rules.ts';
import type { Snapshot } from '../agenda/types.ts';
import { calendarEntry, calendarStamp, type CalendarEntry } from './plan.ts';

export class CalendarError extends Error {
  readonly code: 'permission' | 'storage' | 'unavailable' | 'changed';
  constructor(code: CalendarError['code']) { super(code); this.code = code; this.name = 'CalendarError'; }
}

export type CalendarLink = { key: string; eventId: string; token: string; stamp: string };
export type CalendarPort = {
  load(scope: string): Promise<CalendarLink[]>;
  save(scope: string, links: CalendarLink[]): Promise<void>;
  permission(ask: boolean): Promise<boolean>;
  create(entry: CalendarEntry): Promise<CalendarLink>;
  owned(link: CalendarLink): Promise<boolean>;
  update(link: CalendarLink, entry: CalendarEntry): Promise<void>;
  remove(link: CalendarLink): Promise<void>;
  open(link: CalendarLink): Promise<void>;
  openSettings(): Promise<void>;
};

export function readCalendarLinks(json: string | null): CalendarLink[] {
  if (json === null) return [];
  try {
    const links: unknown = JSON.parse(json);
    if (!Array.isArray(links) || !links.every((link: CalendarLink | null) => link
      && [link.key, link.eventId, link.token, link.stamp].every((value) => typeof value === 'string' && value.length > 0))
      || ['key', 'eventId', 'token'].some((field) =>
        new Set(links.map((link: CalendarLink) => link[field as keyof CalendarLink])).size !== links.length)) throw new Error();
    return links as CalendarLink[];
  } catch { throw new CalendarError('storage'); }
}

// Every call is serialized by the provider, including refreshes and repeated taps.
export async function addCalendarEntry(port: CalendarPort, scope: string, entry: CalendarEntry) {
  const links = await port.load(scope);
  const previous = links.find(({ key }) => key === entry.key);
  const stamp = calendarStamp(entry);
  if (previous && await port.owned(previous)) {
    if (previous.stamp !== stamp) {
      await port.update(previous, entry);
      await port.save(scope, links.map((link) => link === previous ? { ...link, stamp } : link));
    }
    return;
  }
  const created = await port.create(entry);
  try {
    await port.save(scope, [...links.filter(({ key }) => key !== entry.key), created]);
  } catch (error) {
    // The reservation is untouched. Undo this calendar write if its local link cannot be saved.
    await port.remove(created);
    throw error;
  }
}

export async function syncCalendar(port: CalendarPort, scope: string, snapshot: Snapshot, now = Date.now()) {
  let links = await port.load(scope);
  if (!links.length || snapshot.data.scheduleProblem) return links;
  if (!await port.permission(false)) throw new CalendarError('permission');
  const appointments = ownAppointments(snapshot);
  for (const link of [...links]) {
    const appointment = appointments.find(({ id }) => id === link.key);
    if (!appointment) continue; // Missing data is not proof of cancellation.
    const owned = await port.owned(link);
    if (!owned || appointment.status === 'cancelled') {
      if (owned) await port.remove(link);
      links = links.filter((item) => item !== link);
      await port.save(scope, links);
      continue;
    }
    const entry = calendarEntry(snapshot, link.key, now);
    if (entry && link.stamp !== calendarStamp(entry)) {
      await port.update(link, entry);
      links = links.map((item) => item === link ? { ...link, stamp: calendarStamp(entry) } : item);
      await port.save(scope, links);
    }
  }
  return links;
}

let tail: Promise<void> = Promise.resolve();
export function queueCalendarWork<T>(work: () => Promise<T>): Promise<T> {
  const next = tail.then(work);
  tail = next.then(() => undefined, () => undefined);
  return next;
}
