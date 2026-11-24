import type { Reminder } from './plan.ts';

export type ScheduledReminder = Reminder & { identifier: string };

export type SchedulePort = {
  list(): Promise<ScheduledReminder[]>;
  schedule(reminder: Reminder): Promise<void>;
  cancel(identifier: string): Promise<void>;
};

export type ReminderDriver = SchedulePort & {
  preference(scope: string): Promise<boolean>;
  savePreference(scope: string, enabled: boolean): Promise<void>;
  permission(): Promise<{ granted: boolean; canAskAgain: boolean }>;
  requestPermission(): Promise<{ granted: boolean; canAskAgain: boolean }>;
  openSettings(): Promise<void>;
};

export async function reconcileReminders(port: SchedulePort, scope: string | null, reminders?: Reminder[]) {
  const remaining = new Map(reminders?.map((reminder) => [reminder.key, reminder]));
  for (const scheduled of await port.list()) {
    if (scheduled.scope !== scope) {
      await port.cancel(scheduled.identifier);
      continue;
    }
    if (scheduled.kind === 'test' || reminders === undefined) continue;

    const next = remaining.get(scheduled.key);
    if (next && next.at === scheduled.at && next.title === scheduled.title && next.body === scheduled.body) {
      remaining.delete(scheduled.key);
    } else {
      await port.cancel(scheduled.identifier);
    }
  }
  for (const reminder of remaining.values()) await port.schedule(reminder);
}

export function readReminder(value?: Record<string, unknown>): Omit<Reminder, 'title' | 'body'> | null {
  if (value?.source !== 'premium-barber-local-reminder-v1' || typeof value.scope !== 'string'
    || typeof value.key !== 'string' || typeof value.at !== 'number' || !Number.isFinite(value.at)
    || (value.kind !== 'appointment' && value.kind !== 'test')) return null;
  return { scope: value.scope, kind: value.kind, key: value.key, at: value.at };
}

let tail: Promise<void> = Promise.resolve();

export function queueReminderWork<T>(work: () => Promise<T>): Promise<T> {
  const result = tail.then(work);
  tail = result.then(() => undefined, () => undefined);
  return result;
}
