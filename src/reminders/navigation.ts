import { normalizeApiOrigin } from '../catalog/config.ts';
import { readReminder } from './scheduler.ts';

export type ReminderTarget = { origin: string; userId: string; appointmentId: string | null };

// Notification data identifies a reservation; it never supplies a URL to open or grants access.
export function reminderTarget(data?: Record<string, unknown>): ReminderTarget | null {
  const reminder = readReminder(data);
  if (!reminder) return null;
  try {
    const scope: unknown = JSON.parse(reminder.scope);
    if (!Array.isArray(scope) || scope.length !== 2) return null;
    const [origin, userId] = scope as unknown[];
    if (typeof origin !== 'string' || normalizeApiOrigin(origin) !== origin
      || typeof userId !== 'string' || !userId || userId.length > 200) return null;
    const id = reminder.kind === 'appointment' ? reminder.key : data?.appointmentId;
    if (id !== undefined && (typeof id !== 'string' || !id || id.length > 200)) return null;
    return { origin, userId, appointmentId: typeof id === 'string' ? id : null };
  } catch { return null; }
}

export function reminderRoute(target: ReminderTarget, origin: string | null) {
  if (origin !== target.origin) return null;
  return target.appointmentId
    ? { pathname: '/turno' as const, params: { id: target.appointmentId, cuenta: target.userId } }
    : { pathname: '/perfil' as const };
}
