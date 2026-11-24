import { isUpcoming, ownAppointments, startAt } from '../agenda/rules.ts';
import type { Snapshot } from '../agenda/types.ts';

export const reminderTitle = 'Tu turno en Premium Barber 💈';
export const reminderLeadTime = 24 * 60 * 60 * 1000;

export type Reminder = {
  scope: string;
  kind: 'appointment' | 'test';
  key: string;
  at: number;
  title: string;
  body: string;
  appointmentId?: string;
};

export function reminderScope(origin: string | null, snapshot: Snapshot | null): string | null {
  const user = snapshot?.user;
  return origin && user?.active && user.role === 'client' ? JSON.stringify([origin, user.id]) : null;
}

export function reminderText(time: string, barberName?: string) {
  const firstName = barberName?.trim().split(/\s+/u)[0];
  return `¡Acordate! Mañana a las ${time} te espero en la barbería. — ${firstName || 'Tu barbero'}`;
}

export function planReminders(snapshot: Snapshot, scope: string, now = Date.now()): Reminder[] | undefined {
  // A failed agenda read is not evidence that reservations were cancelled.
  if (snapshot.data.scheduleProblem) return undefined;

  return ownAppointments(snapshot).flatMap((item) => {
    const at = startAt(item.date, item.time) - reminderLeadTime;
    if (!isUpcoming(item, now) || at <= now) return [];
    const barber = snapshot.data.bookingBarbers?.find(({ id }) => id === item.barberId);
    return [{
      scope, kind: 'appointment', key: item.id, at, title: reminderTitle,
      body: reminderText(item.time, barber?.name),
    }];
  });
}
