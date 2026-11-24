import assert from 'node:assert/strict';
import test from 'node:test';

import { appointmentAccess } from '../src/agenda/detail.ts';
import type { Appointment, Snapshot } from '../src/agenda/types.ts';
import { reminderRoute, reminderTarget } from '../src/reminders/navigation.ts';

const origin = 'https://agenda.example.test';
const user = { id: 'client-a', name: 'Cliente', email: 'test@example.test', role: 'client', active: true };
const item: Appointment = { id: 'turn-1', userId: user.id, barberId: 'mateo', serviceId: 'corte', serviceName: 'Corte',
  date: '2026-12-03', time: '14:30', status: 'confirmed', price: 650, assignedRandom: false };
const state: Snapshot = { user, data: { appointments: [item], blocks: [], bookingBarbers: [], bookingServices: [], products: [], notifications: [] } };
const data = { source: 'premium-barber-local-reminder-v1', scope: JSON.stringify([origin, user.id]),
  kind: 'appointment', key: item.id, at: Date.parse('2026-12-02T17:30:00Z') };

test('notification navigation accepts an owned namespace and only builds the reservation detail route', () => {
  const target = reminderTarget({ ...data, url: 'https://untrusted.example.test' });
  assert.deepEqual(target, { origin, userId: user.id, appointmentId: item.id });
  assert.deepEqual(reminderRoute(target!, origin), { pathname: '/turno', params: { id: item.id, cuenta: user.id } });
  assert.equal(reminderRoute(target!, 'http://192.168.1.9:5123'), null);
});

test('malformed notifications, unrelated Expo applications and invalid origins are ignored', () => {
  for (const invalid of [undefined, {}, { ...data, source: 'other-app' }, { ...data, key: '' },
    { ...data, scope: 'invalid-json' }, { ...data, scope: JSON.stringify(['javascript:alert(1)', user.id]) },
    { ...data, scope: JSON.stringify([origin, '']) }, { ...data, scope: JSON.stringify([origin, user.id, 'extra']) }])
    assert.equal(reminderTarget(invalid), null);
});

test('test notifications open a real reservation when one exists; fictitious examples do not invent a booking', () => {
  assert.equal(reminderTarget({ ...data, kind: 'test', appointmentId: item.id })?.appointmentId, item.id);
  const preview = reminderTarget({ ...data, kind: 'test', key: 'preview' });
  assert.deepEqual(reminderRoute(preview!, origin), { pathname: '/perfil' });
});

test('a reminder does not bypass login, account ownership or staff restrictions', () => {
  assert.equal(appointmentAccess(null, item.id).kind, 'loading');
  assert.equal(appointmentAccess({ ...state, user: null }, item.id, user.id).kind, 'login');
  assert.equal(appointmentAccess({ ...state, user: { ...user, id: 'other-account' } }, item.id, user.id).kind, 'account');
  assert.equal(appointmentAccess({ ...state, user: { ...user, role: 'admin' } }, item.id, user.id).kind, 'account');
  assert.equal(appointmentAccess({ ...state, user: { ...user, active: false } }, item.id, user.id).kind, 'account');
  assert.equal(appointmentAccess(state, 'missing', user.id).kind, 'missing');
  assert.equal(appointmentAccess(state, item.id, user.id).kind, 'found');
});

test('reservation detail reads the current cancellation or new time instead of a notification copy', () => {
  const moved = { ...item, time: '16:00' };
  const updated = { ...state, data: { ...state.data, appointments: [moved] } };
  const found = appointmentAccess(updated, item.id, user.id);
  assert.equal(found.kind === 'found' && found.item.time, '16:00');
  const cancelled = appointmentAccess({ ...updated, data: { ...updated.data, appointments: [{ ...moved, status: 'cancelled' }] } }, item.id, user.id);
  assert.equal(cancelled.kind === 'found' && cancelled.item.status, 'cancelled');
  assert.equal(appointmentAccess({ ...state, data: { ...state.data, appointments: [{ ...item, userId: 'other-account' }] } }, item.id).kind, 'missing');
});
