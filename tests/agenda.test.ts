import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, createAgendaClient } from '../src/agenda/api.ts';
import { allowedDays, availableTimes, canChange, localDay, ownAppointments, selection, statusLabel } from '../src/agenda/rules.ts';
import type { Appointment, Snapshot } from '../src/agenda/types.ts';

const now = Date.parse('2026-11-17T11:00:00Z');
const appointment: Appointment = {
  id: 'my-turn', userId: 'client', barberId: 'mateo', date: '2026-11-17', time: '11:00',
  serviceId: 'sql-service-1', serviceName: 'Corte de cabello', price: 650, status: 'confirmed', assignedRandom: false,
};
const snapshot: Snapshot = {
  user: { id: 'client', name: 'Cliente', email: 'prueba@example.test', active: true, role: 'client' },
  data: {
    appointments: [appointment, { ...appointment, id: '', userId: '', time: '09:00' },
      { ...appointment, id: 'else', userId: 'other', time: '12:00', status: 'cancelled' }],
    blocks: [{ barberId: 'nico', date: appointment.date, start: '10:00', end: '10:30' }],
    bookingBarbers: [{ id: 'mateo', name: 'Mateo', initials: 'MS' }, { id: 'nico', name: 'Nicolás', initials: 'NC' }],
    bookingServices: [{ id: 'sql-service-1', name: appointment.serviceName, price: 650 }],
    products: [], notifications: [],
  },
};

test('finds Uruguay dates even when it is already tomorrow in UTC and skips Sunday', () => {
  const midnight = Date.parse('2026-11-22T02:30:00Z');
  assert.equal(localDay(midnight), '2026-11-21');
  assert.equal(allowedDays(midnight)[0], '2026-11-21');
  assert.equal(allowedDays(midnight)[1], '2026-11-23');
  assert(!allowedDays(midnight).includes('2027-01-22'));
});

test('respects busy slots, blocks, random assignment and the customer overlap rule', () => {
  const fixed = availableTimes(snapshot, appointment.date, 'mateo', undefined, now);
  const shared = availableTimes(snapshot, appointment.date, 'random', undefined, now);
  assert(!fixed.includes('09:00') && shared.includes('09:00'));
  assert(!availableTimes(snapshot, appointment.date, 'nico', undefined, now).includes('10:00'));
  assert(!shared.includes('11:00'));
  assert(availableTimes(snapshot, appointment.date, 'mateo', appointment.id, now).includes('11:00'));
  assert(shared.includes('12:00'));
  assert.deepEqual(availableTimes(snapshot, '2026-11-22', 'random', undefined, now), []);
});

test('only shows owned appointments and honors the exact cancellation cutoff', () => {
  assert.deepEqual(ownAppointments(snapshot), [appointment]);
  assert.deepEqual(ownAppointments({ ...snapshot, user: null }), []);
  assert.deepEqual(ownAppointments({ ...snapshot, user: { ...snapshot.user!, role: 'admin' } }), []);
  assert.equal(canChange(appointment, Date.parse('2026-11-17T12:00:00Z')), true);
  assert.equal(canChange(appointment, Date.parse('2026-11-17T12:00:01Z')), false);
  assert.equal(statusLabel(appointment, Date.parse('2026-11-17T16:00:00Z')), 'Pendiente de cierre');
});

test('uses the existing session and carries the original selection when changing or canceling a turn', async () => {
  const paths: string[] = [];
  let lastBody: unknown;
  const api = createAgendaClient('http://127.0.0.1:5123', async (url, init) => {
    paths.push(String(url));
    assert.equal(init?.credentials, 'include');
    lastBody = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    return String(url).endsWith('/cancel') ? new Response(null, { status: 200 })
      : Response.json(appointment);
  });
  const expectedSelection = selection(appointment);
  await api.book({ date: appointment.date, time: '11:30', serviceId: 'sql-service-1', barberId: 'mateo',
    expectedPrice: 650, requestId: '89afc105-a466-41ce-9588-c7d6bd6be8b7', editId: appointment.id, expectedSelection });
  assert.deepEqual((lastBody as { expectedSelection?: unknown }).expectedSelection, expectedSelection);
  await api.cancel(appointment.id, expectedSelection);
  assert.deepEqual(lastBody, { expectedSelection });
  assert.deepEqual(paths, ['http://127.0.0.1:5123/api/appointments', 'http://127.0.0.1:5123/api/appointments/my-turn/cancel']);
});

test('preserves a booking conflict from ASP.NET so the app can ask for a different time', async () => {
  const api = createAgendaClient('http://127.0.0.1:5123', async () =>
    new Response(JSON.stringify({ code: 'booking.unavailable', message: 'Ya se reservó.', action: 'Elegí otro horario.' }),
      { status: 409, headers: { 'Content-Type': 'application/problem+json' } }));
  await assert.rejects(api.book({
    date: appointment.date, time: appointment.time, serviceId: appointment.serviceId, barberId: 'random',
    expectedPrice: 650, requestId: '89afc105-a466-41ce-9588-c7d6bd6be8b7',
  }), (error) => error instanceof ApiError && error.code === 'booking.unavailable'
    && error.status === 409 && error.hint === 'Elegí otro horario.');
});
