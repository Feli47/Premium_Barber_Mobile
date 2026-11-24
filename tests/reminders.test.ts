import assert from 'node:assert/strict';
import test from 'node:test';

import type { Appointment, Snapshot } from '../src/agenda/types.ts';
import { planReminders, reminderScope, reminderText, reminderTitle, type Reminder } from '../src/reminders/plan.ts';
import { readReminder, reconcileReminders, type ScheduledReminder } from '../src/reminders/scheduler.ts';

const user = { id: 'client-a', name: 'Cliente privado', email: 'test@example.test', role: 'client', active: true };
const base: Appointment = {
  id: 'turn-1', userId: user.id, date: '2026-12-03', time: '14:30', barberId: 'mateo', status: 'confirmed',
  serviceId: 'corte', serviceName: 'Corte', price: 650, assignedRandom: false,
};
const snapshot = (appointments: Appointment[]): Snapshot => ({
  user, data: {
    appointments, blocks: [], products: [], notifications: [], bookingServices: [],
    bookingBarbers: [{ id: 'mateo', name: 'Mateo Silva', initials: 'MS' }],
  },
});
const scope = reminderScope('https://agenda.example.test', snapshot([]))!;
const now = Date.parse('2026-12-01T20:00:00Z');

test('programs the friendly message for the actual barber and time 24 hours before the Uruguay appointment', () => {
  const [planned] = planReminders(snapshot([base]), scope, now)!;
  assert.deepEqual(planned, {
    scope, kind: 'appointment', key: base.id, at: Date.parse('2026-12-02T17:30:00Z'),
    title: 'Tu turno en Premium Barber 💈',
    body: '¡Acordate! Mañana a las 14:30 te espero en la barbería. — Mateo',
  });
  assert.equal(reminderText('16:00'), '¡Acordate! Mañana a las 16:00 te espero en la barbería. — Tu barbero');
});

test('does not invent a reminder for cancelled, past, last-minute, or someone else’s appointments', () => {
  assert.deepEqual(planReminders(snapshot([
    { ...base, status: 'cancelled' },
    { ...base, id: 'other', userId: 'client-b' },
    { ...base, id: 'walk-in', status: 'completed' },
    { ...base, id: 'past', date: '2026-12-01' },
    { ...base, id: 'too-late', date: '2026-12-02' },
  ]), scope, now), []);
  assert.deepEqual(planReminders(snapshot([base]), scope, Date.parse('2026-12-02T17:30:00Z')), []);
  const failed = snapshot([base]);
  failed.data.scheduleProblem = { code: 'booking_catalog.unavailable' };
  assert.equal(planReminders(failed, scope, now), undefined);
  assert.equal(reminderScope('https://agenda.example.test', { ...failed, user: { ...user, role: 'admin' } }), null);
});

function mockDevice() {
  const items = new Map<string, ScheduledReminder>();
  let lastId = 0;
  return {
    items,
    async list() { return Array.from(items.values()); },
    async schedule(r: Reminder) {
      const identifier = String(++lastId);
      items.set(identifier, { ...r, identifier });
    },
    async cancel(id: string) { items.delete(id); },
  };
}

test('reloading keeps one reminder, rebooking replaces it, and canceling removes it', async () => {
  const device = mockDevice();
  const initial = planReminders(snapshot([base]), scope, now)!;
  await reconcileReminders(device, scope, initial);
  await reconcileReminders(device, scope, initial);
  assert.deepEqual([...device.items.keys()], ['1']);
  const moved = planReminders(snapshot([{ ...base, time: '15:00' }]), scope, now)!;
  await reconcileReminders(device, scope, moved);
  assert.deepEqual([...device.items.keys()], ['2']);
  assert.equal(device.items.get('2')?.at, Date.parse('2026-12-02T18:00:00Z'));
  assert.match(device.items.get('2')!.body, /15:00/);
  await reconcileReminders(device, scope, planReminders(snapshot([{ ...base, status: 'cancelled' }]), scope, now));
  assert.equal(device.items.size, 0);
});

test('connectivity failures preserve the current account’s alerts, while switching accounts or disabling removes them', async () => {
  const device = mockDevice();
  const [planned] = planReminders(snapshot([base]), scope, now)!;
  await device.schedule(planned!);
  await device.schedule({ ...planned!, scope: 'another-account' });
  await device.schedule({ ...planned!, kind: 'test', key: 'preview', title: reminderTitle });
  await reconcileReminders(device, scope);
  assert.deepEqual(Array.from(device.items.keys()), ['1', '3']);
  await reconcileReminders(device, scope, [planned!]);
  assert.deepEqual(Array.from(device.items.keys()), ['1', '3']);
  await reconcileReminders(device, null);
  assert.equal(device.items.size, 0);
});

test('only native notifications bearing the reminder namespace can be removed by reconciliation', () => {
  const data = { scope, kind: 'appointment', key: 'x', at: now };
  assert.equal(readReminder(data), null);
  assert.equal(readReminder({ ...data, source: 'other-project' }), null);
  assert.deepEqual(readReminder({ ...data, source: 'premium-barber-local-reminder-v1' }), data);
});
