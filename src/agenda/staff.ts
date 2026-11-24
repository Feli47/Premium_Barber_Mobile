import { isLocalOnlyAddress, isPrivateIpv4, normalizeApiOrigin } from '../catalog/config.ts';
import { localDay, startAt } from './rules.ts';
import type { Account, Appointment, Barber, LoginInput, MetricRow, ReportPeriod, Snapshot, StaffRole } from './types.ts';

export function staffRole(user?: Account | null): StaffRole | null {
  return user?.active && (user.role === 'admin' || user.role === 'barber') ? user.role : null;
}

export function roleHome(user?: Account | null) {
  const role = staffRole(user);
  if (role === 'admin') return '/admin';
  if (role === 'barber') return '/barbero';
  return user?.active && user.role === 'client' ? '/perfil' : null;
}

export function enableDemoAccess(flag: string | undefined, origin: string | null) {
  const normalized = origin && normalizeApiOrigin(origin);
  if (flag !== '1' || !normalized) return false;
  const host = normalized.split('://')[1]?.split(':')[0] ?? '';
  return isPrivateIpv4(host) || host.endsWith('.local') || isLocalOnlyAddress(normalized);
}

export function demoLogin(role: StaffRole): LoginInput {
  return { email: role === 'admin' ? 'admin@premium.demo' : 'barbero@premium.demo', password: 'Demo1234!' };
}

export function staffAppointments(snapshot: Snapshot | null): Appointment[] {
  const user = snapshot?.user;
  const role = staffRole(user);
  if (!snapshot || snapshot.data.scheduleProblem || !role) return [];
  return snapshot.data.appointments.filter((item) => item.id && (role === 'admin' || item.barberId === user?.barberId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}

export function closureActions(item: Appointment, now: number) {
  const elapsed = (now - startAt(item.date, item.time)) / 60000;
  return { complete: item.status === 'confirmed' && elapsed >= 30, absence: item.status === 'confirmed' && elapsed >= 10 };
}

export function pendingQueue(appointments: readonly Appointment[], team: readonly Barber[], barberId: string, now: number) {
  const pending = appointments.filter((item) => closureActions(item, now).complete);
  const counts = new Map<string, number>();
  for (const item of pending) counts.set(item.barberId, (counts.get(item.barberId) ?? 0) + 1);

  const names = team.map((barber) => barber.name.trim());
  const firstNames = names.map((name) => name.split(/\s+/)[0] ?? '');
  const options = [{ id: '', name: 'Todo el equipo', count: pending.length }, ...team.map(({ id }, index) => {
    const first = firstNames[index];
    const unique = first && firstNames.filter((name) => name.toLowerCase() === first.toLowerCase()).length === 1;
    return { id, name: (unique ? first : names[index]) || 'Barbero', count: counts.get(id) ?? 0 };
  })];
  const selected = options.find((option) => option.id === barberId) ?? { id: '', name: 'Todo el equipo', count: pending.length };

  const groups = new Map<string, Appointment[]>();
  const queue = pending.filter((item) => !selected.id || item.barberId === selected.id);
  queue.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
  for (const item of queue) {
    const day = groups.get(item.date);
    if (day) day.push(item);
    else groups.set(item.date, [item]);
  }
  return { total: pending.length, selected, options, groups: Array.from(groups, ([date, items]) => ({ date, items })) };
}

export function pendingLabel(count: number) {
  return `${count} ${count === 1 ? 'pendiente' : 'pendientes'}`;
}

export function busiest(rows: readonly MetricRow[]) {
  const count = Math.max(0, ...rows.map((row) => row.count));
  return count > 0 ? rows.filter((row) => row.count === count) : [];
}

export function shiftDay(date: string, offset: number) {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

export type PeriodKind = 'week' | 'month';
export function reportPeriod(kind: PeriodKind, day = localDay()): ReportPeriod {
  const date = new Date(day + 'T12:00:00Z');
  if (kind === 'week') {
    const from = shiftDay(day, -((date.getUTCDay() + 6) % 7));
    return { from, to: shiftDay(from, 6) };
  }
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0, 12));
  return { from: day.slice(0, 7) + '-01', to: last.toISOString().slice(0, 10) };
}

export function shiftPeriod(kind: PeriodKind, day: string, offset: number) {
  if (kind === 'week') return shiftDay(day, offset * 7);
  const value = new Date(day.slice(0, 7) + '-01T12:00:00Z');
  value.setUTCMonth(value.getUTCMonth() + offset);
  return value.toISOString().slice(0, 10);
}

export function intervalOverlaps(start: string, end: string, otherStart: string, otherEnd: string) {
  return start < otherEnd && end > otherStart;
}
