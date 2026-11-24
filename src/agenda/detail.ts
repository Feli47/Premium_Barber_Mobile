import { ownAppointments } from './rules.ts';
import type { Snapshot } from './types.ts';

export function appointmentAccess(snapshot: Snapshot | null, id: string, expectedUserId?: string) {
  if (!snapshot) return { kind: 'loading' as const };
  if (!snapshot.user) return { kind: 'login' as const };
  if (!snapshot.user.active || snapshot.user.role !== 'client'
    || (expectedUserId && snapshot.user.id !== expectedUserId)) return { kind: 'account' as const };
  const item = ownAppointments(snapshot).find((appointment) => appointment.id === id);
  return item ? { kind: 'found' as const, item } : { kind: 'missing' as const };
}
