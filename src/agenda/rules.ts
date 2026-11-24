import type { Appointment, Selection, Snapshot } from './types.ts';

export const randomBarber = 'random';
export const cutoffHours = 2;
const hourMs = 3600000;
const dayMs = 24 * hourMs;
export const slots = Array.from({ length: 20 }, (_, i) =>
  `${String(9 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

export function localDay(now = Date.now()) {
  return new Date(now - 3 * hourMs).toISOString().slice(0, 10);
}

export function startAt(date: string, time: string) {
  return Date.parse(`${date}T${time}:00-03:00`);
}

export function allowedDays(now = Date.now()) {
  const today = Date.parse(localDay(now) + 'T12:00:00Z');
  return Array.from({ length: 61 }, (_, i) => new Date(today + i * dayMs))
    .filter((date) => date.getUTCDay() !== 0).map((date) => date.toISOString().slice(0, 10));
}

function shortDate(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('es-UY', { ...options, timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
}
export function dateTitle(date: string) {
  return shortDate(date, { weekday: 'long', day: 'numeric', month: 'long' });
}
export function dateChip(date: string) {
  return shortDate(date, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function isUpcoming(item: Appointment, now = Date.now()) {
  return item.status === 'confirmed' && startAt(item.date, item.time) > now;
}
export function canChange(item: Appointment, now = Date.now()) {
  return isUpcoming(item, now) && startAt(item.date, item.time) - now >= cutoffHours * hourMs;
}
export function selection(item: Appointment): Selection {
  const { date, time, barberId, serviceId, assignedRandom } = item;
  return { date, time, barberId, serviceId, assignedRandom };
}
export function ownAppointments(state: Snapshot | null): Appointment[] {
  if (state?.user?.role !== 'client' || !state.user.active) return [];
  return state.data.appointments.filter((item) => item.id && item.userId === state.user?.id)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}
export function statusLabel(item: Appointment, now = Date.now()) {
  if (item.status === 'cancelled') return 'Cancelado';
  if (item.status === 'completed') return 'Realizado';
  if (item.status === 'no-show') return 'Ausente';
  return isUpcoming(item, now) ? 'Confirmado' : 'Pendiente de cierre';
}

export function availableTimes(
  state: Snapshot | null, date: string, barberId: string, editId?: string, now = Date.now(),
) {
  if (!state || state.data.scheduleProblem || !allowedDays(now).includes(date)) return [];
  const barbers = (state.data.bookingBarbers ?? []).filter((b) => barberId === randomBarber || b.id === barberId);
  const owned = ownAppointments(state);
  return slots.filter((time) => startAt(date, time) > now
    && !owned.some((a) => a.id !== editId && a.date === date && a.time === time && a.status !== 'cancelled')
    && barbers.some(({ id }) =>
      !state.data.appointments.some((a) => a.id !== editId && a.barberId === id && a.date === date && a.time === time && a.status !== 'cancelled')
      && !state.data.blocks.some((block) => block.barberId === id && block.date === date && time >= block.start && time < block.end)));
}
