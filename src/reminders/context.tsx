import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useAgenda, useConnection } from '../agenda/context';
import { isUpcoming, ownAppointments } from '../agenda/rules';
import { deviceReminders } from './device';
import { planReminders, reminderScope, reminderText, reminderTitle } from './plan';
import { queueReminderWork, reconcileReminders } from './scheduler';

type Mode = 'off' | 'on' | 'blocked';
type Notice = { title: string; body?: string; issue?: boolean };
type Controls = {
  supported: boolean;
  mode: Mode;
  busy: boolean;
  canTest: boolean;
  issue: boolean;
  notice?: Notice;
  enable(): Promise<void>;
  disable(): Promise<void>;
  sendTest(): Promise<void>;
  openSettings(): Promise<void>;
  retry(): void;
};

const ReminderContext = createContext<Controls | null>(null);

export function ReminderProvider({ children }: { children: ReactNode }) {
  const { snapshot, refresh } = useAgenda();
  const { origin } = useConnection();
  const scope = reminderScope(origin, snapshot);
  const [status, setStatus] = useState<{ scope: string; mode: Mode; issue: boolean }>();
  const [notice, setNotice] = useState<{ scope: string; info: Notice }>();
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const working = useRef(false);
  const current = status?.scope === scope ? status : undefined;
  const mode = current?.mode ?? 'off';

  useEffect(() => {
    const driver = deviceReminders;
    if (!driver || !snapshot) return;
    let stopped = false;

    void queueReminderWork(async () => {
      if (stopped) return;
      if (!scope) return reconcileReminders(driver, null);
      let resolved: Mode = 'off';
      try {
        const enabled = await driver.preference(scope);
        if (enabled) resolved = (await driver.permission()).granted ? 'on' : 'blocked';
        if (stopped) return;
        await reconcileReminders(driver, resolved === 'on' ? scope : null, planReminders(snapshot, scope));
        if (!stopped) setStatus({ scope, mode: resolved, issue: false });
      } catch {
        if (!stopped) setStatus({ scope, mode: resolved, issue: true });
      }
    }).catch(() => {});
    return () => { stopped = true; };
  }, [revision, scope, snapshot]);

  useEffect(() => {
    if (!deviceReminders || !scope) return;
    let previous = AppState.currentState;
    const event = AppState.addEventListener('change', (state) => {
      if (state === 'active' && previous !== 'active') {
        setRevision((value) => value + 1);
        void refresh();
      }
      previous = state;
    });
    return () => event.remove();
  }, [refresh, scope]);

  async function act(kind: 'enable' | 'disable' | 'test') {
    const driver = deviceReminders;
    if (!driver || !scope || working.current || (kind === 'test' && !__DEV__)) return;
    working.current = true;
    setSaving(true);
    setNotice(undefined);
    try {
      const info = await queueReminderWork(async (): Promise<Notice> => {
        if (kind === 'disable') {
          await driver.savePreference(scope, false);
          await reconcileReminders(driver, null);
          return { title: 'Recordatorios desactivados' };
        }
        if (kind === 'test') {
          if (!(await driver.preference(scope)) || !(await driver.permission()).granted)
            return { title: 'Activá los recordatorios para probar el aviso', issue: true };
          for (const item of await driver.list())
            if (item.scope === scope && item.kind === 'test') await driver.cancel(item.identifier);
          const next = ownAppointments(snapshot).find((item) => isUpcoming(item));
          await driver.schedule({ scope, kind: 'test', key: 'preview', at: Date.now() + 5000,
            ...(next ? { appointmentId: next.id } : {}), title: reminderTitle,
            body: next ? `Este es un aviso de prueba. Tocá para ver tu turno del ${next.date} a las ${next.time}.`
              : reminderText('14:30', 'Mateo') });
          return { title: 'Aviso de prueba programado', body: next
            ? 'En unos segundos vas a poder tocar el aviso para abrir tu próximo turno.'
            : 'La hora es de ejemplo. Al tocarlo volvés al perfil; reservá un turno para probar la apertura de una reserva real.' };
        }
        const permission = await driver.requestPermission();
        await driver.savePreference(scope, true);
        if (!permission.granted) {
          setStatus({ scope, mode: 'blocked', issue: false });
          return { title: 'El celular no dio permiso',
            body: 'Podés permitir las notificaciones en los ajustes del celular.', issue: true };
        }
        if (snapshot) await reconcileReminders(driver, scope, planReminders(snapshot, scope));
        return { title: 'Recordatorios activados', body: 'Te avisamos 24 horas antes de los turnos con suficiente anticipación.' };
      });
      setNotice({ scope, info });
      if (kind !== 'test') setRevision((value) => value + 1);
    } catch {
      setNotice({ scope, info: { title: 'No pudimos actualizar los recordatorios',
        body: 'Volvé a intentar en un momento.', issue: true } });
      setRevision((value) => value + 1);
    } finally {
      working.current = false;
      setSaving(false);
    }
  }

  return <ReminderContext.Provider value={{
    supported: deviceReminders !== null, mode, busy: saving || (!!scope && !current),
    issue: current?.issue ?? false, notice: notice?.scope === scope ? notice?.info : undefined,
    canTest: __DEV__ && deviceReminders !== null, enable: () => act('enable'), disable: () => act('disable'),
    sendTest: () => act('test'),
    openSettings: async () => {
      try { await deviceReminders?.openSettings(); }
      catch {
        if (scope) setNotice({ scope, info: { title: 'Abrí los ajustes del celular para dar permiso', issue: true } });
      }
    },
    retry: () => setRevision((value) => value + 1),
  }}>{children}</ReminderContext.Provider>;
}

export function useReminders() {
  const context = useContext(ReminderContext);
  if (!context) throw new Error('El contexto de recordatorios no está disponible.');
  return context;
}
