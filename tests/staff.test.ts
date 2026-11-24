import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createAgendaClient } from '../src/agenda/api.ts';
import { busiest, closureActions, enableDemoAccess, intervalOverlaps, pendingLabel, pendingQueue, reportPeriod, roleHome, shiftPeriod, staffAppointments } from '../src/agenda/staff.ts';
import type { Account, Appointment, Snapshot } from '../src/agenda/types.ts';

const item: Appointment = {
  id: 'turn-1', userId: 'client', barberId: 'mateo', serviceId: 'corte', date: '2026-11-17', time: '16:00',
  serviceName: 'Corte de cabello', price: 650, status: 'confirmed', assignedRandom: false,
};
const account: Account = { id: 'barber', name: 'Mateo', email: 'barber@example.test', role: 'barber', active: true, barberId: 'mateo' };
const other = { ...item, id: 'turn-2', barberId: 'lucas', time: '10:00' };
const snapshot: Snapshot = {
  user: account,
  data: { appointments: [item, other, { ...other, id: '' }], blocks: [], products: [], notifications: [], bookingBarbers: [], bookingServices: [] },
};

test('staff routes and appointments follow the verified account and never include redacted rows', () => {
  assert.equal(roleHome(account), '/barbero');
  const admin = { ...account, role: 'admin' };
  assert.equal(roleHome(admin), '/admin');
  const customer = { ...account, role: 'client' };
  assert.equal(roleHome(customer), '/perfil');
  assert.equal(roleHome({ ...admin, active: false }), null);
  assert.equal(roleHome({ ...admin, role: 'other' }), null);
  assert.deepEqual(staffAppointments(snapshot), [item]);
  assert.deepEqual(staffAppointments({ ...snapshot, user: admin }), [other, item]);
  assert.deepEqual(staffAppointments({ ...snapshot, user: customer }), []);
  assert.deepEqual(staffAppointments({ ...snapshot, user: { ...account, barberId: null } }), []);
});

test('demo conveniences are opt-in and never target a public URL', () => {
  assert.equal(enableDemoAccess('1', 'http://192.168.1.12:5123'), true);
  assert.equal(enableDemoAccess('1', 'http://127.0.0.1:4173'), true);
  assert.equal(enableDemoAccess('1', 'http://barber.local:5123'), true);
  assert.equal(enableDemoAccess(undefined, 'http://192.168.1.12:5123'), false);
  assert.equal(enableDemoAccess('1', 'https://barber.example.test'), false);
  assert.equal(enableDemoAccess('1', 'http://192.168.1.12.attacker.test:5123'), false);
});

test('matches the ASP.NET thresholds and removes closed and cancelled appointments from pending', () => {
  const now = (time: string) => Date.parse('2026-11-17T' + time + '-03:00');
  assert.deepEqual(closureActions(item, now('16:09:59')), { complete: false, absence: false });
  assert.deepEqual(closureActions(item, now('16:10:00')), { complete: false, absence: true });
  assert.deepEqual(closureActions(item, now('16:29:59')), { complete: false, absence: true });
  assert.deepEqual(closureActions(item, now('16:30:00')), { complete: true, absence: true });
  for (const status of ['completed', 'no-show', 'cancelled'])
    assert.deepEqual(closureActions({ ...item, status }, now('19:00:00')), { complete: false, absence: false });
});

test('ranges include full Monday-to-Sunday weeks and calendar months across year changes', () => {
  assert.deepEqual(reportPeriod('week', '2027-01-01'), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(reportPeriod('month', '2028-02-29'), { from: '2028-02-01', to: '2028-02-29' });
  assert.equal(shiftPeriod('month', '2027-01-31', 1), '2027-02-01');
  assert.equal(shiftPeriod('week', '2027-01-03', 1), '2027-01-10');
  assert(!intervalOverlaps('10:00', '11:00', '11:00', '11:30'));
  assert(intervalOverlaps('10:00', '11:00', '10:30', '11:30'));
});

test('role operations use the existing ASP.NET route contract and session', async () => {
  const paths: string[] = [];
  const api = createAgendaClient('http://test.local', async (url, init) => {
    const { pathname, search } = new URL(String(url));
    paths.push(pathname + search);
    assert.equal(init?.credentials, 'include');
    if (pathname.endsWith('walk-ins')) {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.clientName, 'Cliente de prueba');
      assert.equal(body.expectedPrice, 650);
      assert.ok(body.requestId);
      return Response.json({ ...item, walkIn: true, clientName: body.clientName });
    }
    if (pathname.endsWith('results')) return Response.json({ start: '2026-11-16', end: '2026-11-22', cuts: 1, services: 1, income: 650, cancellations: 0 });
    return new Response(null, { status: 200 });
  });
  const booked = await api.walkIn({ clientName: 'Cliente de prueba', date: item.date, time: item.time,
    serviceId: item.serviceId, expectedPrice: item.price, requestId: '6f939aa7-44de-4574-825d-dd31d34a2c5f' });
  assert.equal(booked.walkIn, true);
  await api.closeAppointment('barber', booked.id, 'complete');
  await api.closeAppointment('admin', 'test/other', 'no-show');
  await api.addBlock({ barberId: item.barberId, date: item.date, start: '11:00', end: '11:30' });
  await api.removeBlock('block-1');
  assert.equal((await api.barberResults(reportPeriod('week', item.date))).income, 650);
  assert.deepEqual(paths, [
    '/api/barber/walk-ins', '/api/barber/appointments/turn-1/complete', '/api/admin/appointments/test%2Fother/no-show',
    '/api/admin/blocks', '/api/admin/blocks/block-1/remove', '/api/barber/results?from=2026-11-16&to=2026-11-22',
  ]);
});

test('counts and groups only pending appointments, in chronological order, and recalculates after closure', () => {
  const team = [
    { id: 'mateo', name: 'Mateo Silva', initials: 'MS' },
    { id: 'lucas', name: 'Lucas Ramos', initials: 'LR' },
    { id: 'nico', name: 'Nicolás Costa', initials: 'NC' },
  ];
  const yesterday = { ...item, id: 'yesterday', date: '2026-11-16' };
  const appointments = [item, other, { ...item, id: 'future', time: '18:00' }, yesterday,
    { ...item, id: 'done', status: 'completed' }, { ...other, id: 'cancelled', status: 'cancelled' }];
  const now = Date.parse('2026-11-17T16:30:00-03:00');
  const all = pendingQueue(appointments, team, '', now);
  assert.deepEqual(all.options.map(({ name, count }) => [name, count]),
    [['Todo el equipo', 3], ['Mateo', 2], ['Lucas', 1], ['Nicolás', 0]]);
  assert.deepEqual(all.groups.map(({ date, items }) => [date, items.map(({ id }) => id)]),
    [['2026-11-16', ['yesterday']], ['2026-11-17', ['turn-2', 'turn-1']]]);
  const mateo = pendingQueue(appointments, team, 'mateo', now);
  assert.equal(mateo.total, 3);
  assert.equal(pendingLabel(mateo.selected.count), '2 pendientes');
  assert.deepEqual(mateo.groups.flatMap(({ items }) => items.map(({ id }) => id)), ['yesterday', 'turn-1']);
  const updated = pendingQueue(appointments.map((row) => row.id === 'yesterday' ? { ...row, status: 'no-show' } : row), team, 'mateo', now);
  assert.equal(updated.total, 2);
  assert.equal(pendingLabel(updated.selected.count), '1 pendiente');
  assert.equal(pendingLabel(pendingQueue(appointments, team, 'nico', now).selected.count), '0 pendientes');
  assert.equal(pendingQueue(appointments, team, 'missing', now).selected.id, '');
});

test('keeps full names when two barbers share a first name', () => {
  const team = [
    { id: 'mateo', name: 'Mateo Silva', initials: 'MS' },
    { id: 'lucas', name: 'Mateo Ramos', initials: 'MR' },
  ];
  const queue = pendingQueue([item], team, 'mateo', Date.parse('2026-11-18T00:00:00-03:00'));
  assert.deepEqual(queue.options.slice(1).map(({ name }) => name), ['Mateo Silva', 'Mateo Ramos']);
});

test('report highlights handle unsorted values, ties and periods without activity', () => {
  const metric = (key: string, count: number) => ({ key, label: key, count, amount: 0 });
  const zero = metric('domingo', 0);
  assert.deepEqual(busiest([]), []);
  assert.deepEqual(busiest([zero]), []);
  assert.deepEqual(busiest([metric('martes', 2), metric('jueves', 7), metric('sábado', 7), zero])
    .map(({ label }) => label), ['jueves', 'sábado']);
});

test('shows an actionable result instead of rendering incomplete admin reports', async () => {
  const partial = { totalIncome: 100, peakWindows: [], incomeByBarber: [], incomeByProduct: [] };
  const api = createAgendaClient('http://test.local', async () => Response.json(partial));
  await assert.rejects(api.adminReports(reportPeriod('month', item.date)), {
    name: 'ApiError', status: 502, message: 'La API no devolvió los reportes del equipo.',
  });
});
