import { ownAppointments, isUpcoming, startAt } from '../agenda/rules.ts';
import type { Snapshot } from '../agenda/types.ts';

export type CalendarEntry = { key: string; title: string; start: number; end: number; notes: string };

export function calendarEntry(snapshot: Snapshot, key: string, now = Date.now()): CalendarEntry | null {
  if (snapshot.data.scheduleProblem) return null;
  const item = ownAppointments(snapshot).find((appointment) => appointment.id === key);
  if (!item || !isUpcoming(item, now)) return null;
  const start = startAt(item.date, item.time);
  if (!Number.isFinite(start)) return null;
  const barber = snapshot.data.bookingBarbers?.find(({ id }) => id === item.barberId)?.name ?? 'Tu barbero';
  return {
    key, title: `Premium Barber · ${item.serviceName}`, start,
    // The existing agenda reserves fixed thirty-minute slots for every service.
    end: start + 30 * 60000,
    notes: `${item.serviceName}\nBarbero: ${barber}\nHorario de Uruguay (UTC−3).\nConsultá y gestioná tu reserva desde Premium Barber.\nCambiar este evento no modifica tu reserva.`,
  };
}

export function calendarStamp(entry: CalendarEntry) { return JSON.stringify(entry); }
