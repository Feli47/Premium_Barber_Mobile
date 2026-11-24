import assert from 'node:assert/strict';
import test from 'node:test';

import type { Appointment, Snapshot } from '../src/agenda/types.ts';
import { calendarEntry, calendarStamp, type CalendarEntry } from '../src/calendar/plan.ts';
import { addCalendarEntry, CalendarError, queueCalendarWork, readCalendarLinks, syncCalendar, type CalendarLink, type CalendarPort } from '../src/calendar/service.ts';

const user = { id: 'client-a', name: 'Cliente', email: 'test@example.test', role: 'client', active: true };
const item: Appointment = { id: 'turn-1', userId: user.id, barberId: 'mateo', serviceId: 'corte', serviceName: 'Corte',
  date: '2026-12-03', time: '14:30', status: 'confirmed', price: 650, assignedRandom: false };
const state = (appointments = [item]): Snapshot => ({ user, data: { appointments, blocks: [], products: [], notifications: [], bookingServices: [],
  bookingBarbers: [{ id: 'mateo', name: 'Mateo Silva', initials: 'MS' }] } });
const scope = JSON.stringify(['https://agenda.example.test', user.id]);
const now = Date.parse('2026-12-01T20:00:00Z');
const entry = () => calendarEntry(state(), item.id, now)!;

function device() {
  const saved = new Map<string, CalendarLink[]>();
  const events = new Map<string, { entry: CalendarEntry; token: string }>();
  let id = 0;
  let permitted = true;
  let failSave = false;
  let prompts = 0;
  const port: CalendarPort = {
    async load(key) { return structuredClone(saved.get(key) ?? []); },
    async save(key, value) { if (failSave) throw new CalendarError('storage'); saved.set(key, structuredClone(value)); },
    async permission(ask) { if (ask) prompts++; return permitted; },
    async create(value) {
      const eventId = `event-${++id}`;
      const token = `reference-${id}`;
      events.set(eventId, { entry: value, token });
      return { key: value.key, eventId, token, stamp: calendarStamp(value) };
    },
    async owned(link) { return events.get(link.eventId)?.token === link.token; },
    async update(link, value) {
      assert.equal(events.get(link.eventId)?.token, link.token);
      events.set(link.eventId, { entry: value, token: link.token });
    },
    async remove(link) { assert.equal(events.get(link.eventId)?.token, link.token); events.delete(link.eventId); },
    async open() {}, async openSettings() {},
  };
  return { port, saved, events, get prompts() { return prompts; },
    revoke() { permitted = false; }, failSave() { failSave = true; } };
}

test('calendar uses the real service and barber with absolute Uruguay dates and a thirty-minute slot', () => {
  const planned = entry();
  assert.equal(planned.start, Date.parse('2026-12-03T17:30:00Z'));
  assert.equal(planned.end, Date.parse('2026-12-03T18:00:00Z'));
  assert.equal(planned.title, 'Premium Barber · Corte');
  assert.match(planned.notes, /Mateo Silva/);
  assert.doesNotMatch(planned.notes, /test@example|Cliente/);
  for (const changed of [{ ...item, status: 'cancelled' }, { ...item, userId: 'other' }, { ...item, date: '2026-11-19' }])
    assert.equal(calendarEntry(state([changed]), item.id, now), null);
  const unavailable = state(); unavailable.data.scheduleProblem = { code: 'database.unavailable' };
  assert.equal(calendarEntry(unavailable, item.id, now), null);
});

test('repeated and simultaneous add requests keep exactly one event', async () => {
  const d = device();
  await Promise.all([1, 2, 3].map(() => queueCalendarWork(() => addCalendarEntry(d.port, scope, entry()))));
  assert.equal(d.events.size, 1);
  assert.equal(d.saved.get(scope)?.length, 1);
});

test('rescheduling updates the same event and cancellation removes it without touching another event', async () => {
  const d = device();
  await addCalendarEntry(d.port, scope, entry());
  d.events.set('personal', { entry: entry(), token: 'unrelated' });
  await syncCalendar(d.port, scope, state([{ ...item, time: '16:00' }]), now);
  assert.equal(d.events.get('event-1')?.entry.start, Date.parse('2026-12-03T19:00:00Z'));
  assert.equal(d.events.size, 2);
  await syncCalendar(d.port, scope, state([{ ...item, status: 'cancelled' }]), now);
  assert.deepEqual([...d.events.keys()], ['personal']);
  assert.equal(d.saved.get(scope)?.length, 0);
});

test('a failed agenda read or missing appointment never deletes a saved event or invents new events', async () => {
  const d = device();
  await addCalendarEntry(d.port, scope, entry());
  const failed = state(); failed.data.scheduleProblem = { code: 'database.unavailable' };
  await syncCalendar(d.port, scope, failed, now);
  await syncCalendar(d.port, scope, state([]), now);
  await syncCalendar(d.port, scope, state([{ ...item, id: 'not-opted-in' }]), now);
  assert.deepEqual([...d.events.keys()], ['event-1']);
});

test('automatic synchronization never prompts for permissions and a revocation leaves the event intact', async () => {
  const d = device();
  await addCalendarEntry(d.port, scope, entry());
  d.revoke();
  await assert.rejects(syncCalendar(d.port, scope, state([{ ...item, status: 'cancelled' }]), now),
    (error) => error instanceof CalendarError && error.code === 'permission');
  assert.equal(d.prompts, 0);
  assert.equal(d.events.size, 1);
});

test('completed appointments remain in calendar history', async () => {
  const d = device();
  await addCalendarEntry(d.port, scope, entry());
  await syncCalendar(d.port, scope, state([{ ...item, status: 'completed' }]), Date.parse('2026-12-04T17:00:00Z'));
  assert.equal(d.events.size, 1);
});

test('an event removed manually is not recreated until the customer explicitly adds it again', async () => {
  const d = device();
  await addCalendarEntry(d.port, scope, entry());
  d.events.clear();
  await syncCalendar(d.port, scope, state(), now);
  assert.equal(d.events.size, 0);
  assert.equal(d.saved.get(scope)?.length, 0);
  await addCalendarEntry(d.port, scope, entry());
  assert.deepEqual([...d.events.keys()], ['event-2']);
});

test('ownership markers protect unrelated events even if a stored event id was reused', async () => {
  const d = device();
  await addCalendarEntry(d.port, scope, entry());
  d.events.set('event-1', { entry: { ...entry(), title: 'Personal' }, token: 'different-owner' });
  await syncCalendar(d.port, scope, state([{ ...item, status: 'cancelled' }]), now);
  assert.equal(d.events.get('event-1')?.entry.title, 'Personal');
  assert.equal(d.saved.get(scope)?.length, 0);
});

test('separate accounts have separate opt-ins and cannot synchronize each other’s calendar links', async () => {
  const d = device();
  await addCalendarEntry(d.port, scope, entry());
  await syncCalendar(d.port, 'other-account-scope', state([{ ...item, status: 'cancelled' }]), now);
  assert.equal(d.events.size, 1);
  assert.equal(d.saved.get(scope)?.length, 1);
});

test('a local storage failure rolls back the new native event instead of leaving a duplicate for retry', async () => {
  const d = device(); d.failSave();
  await assert.rejects(addCalendarEntry(d.port, scope, entry()), CalendarError);
  assert.equal(d.events.size, 0);
});

test('damaged local links are rejected instead of silently discarding references and creating duplicates', () => {
  assert.deepEqual(readCalendarLinks(null), []);
  for (const value of ['invalid', '{}', '[null]', '[{}]', JSON.stringify([
    { key: 'a', eventId: '1', token: 't', stamp: 's' }, { key: 'b', eventId: '1', token: 't', stamp: 's' },
  ])]) assert.throws(() => readCalendarLinks(value), CalendarError);
});
