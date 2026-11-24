import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';

import { useAgenda, useConnection } from '../agenda/context';
import { reminderScope } from '../reminders/plan';
import { deviceCalendar } from './device';
import { calendarEntry } from './plan';
import { addCalendarEntry, CalendarError, queueCalendarWork, syncCalendar, type CalendarLink } from './service';

type Notice = { key?: string; title: string; body?: string; issue?: boolean; permission?: boolean };
type Controls = {
  supported: boolean; busy: boolean; links: CalendarLink[]; notice?: Notice;
  add(key: string): Promise<void>; open(key: string): Promise<void>; retry(): void; openSettings(): Promise<void>;
};
const CalendarContext = createContext<Controls | null>(null);

function explain(error: unknown): Notice {
  if (error instanceof CalendarError && error.code === 'permission')
    return { title: 'El calendario necesita tu permiso', permission: true, issue: true,
      body: 'Podés dar acceso desde los ajustes del celular y volver a intentar.' };
  if (error instanceof CalendarError && error.code === 'changed')
    return { title: 'Revisemos ese turno', issue: true,
      body: 'La reserva o el evento cambió. Actualizá los datos antes de volver a guardarlo.' };
  return { title: 'No pudimos actualizar el calendario', issue: true,
    body: 'Tu reserva sigue en Premium Barber. Revisá que el calendario del celular esté disponible y volvé a intentar.' };
}

export function CalendarProvider({ children }: { children: ReactNode }) {
  const { snapshot, refresh } = useAgenda();
  const { origin } = useConnection();
  const scope = reminderScope(origin, snapshot);
  const [state, setState] = useState<{ scope: string; links: CalendarLink[]; notice?: Notice }>();
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const working = useRef(false);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const current = state?.scope === scope ? state : undefined;

  useEffect(() => {
    const port = deviceCalendar;
    if (!port || !scope || !snapshot) return;
    let stopped = false;
    void queueCalendarWork(async () => {
      if (stopped) return;
      let knownLinks: CalendarLink[] = [];
      try {
        knownLinks = await port.load(scope);
        const links = await syncCalendar(port, scope, snapshot);
        if (!stopped) setState((previous) => ({ scope, links,
          notice: previous?.scope === scope && !previous.notice?.issue ? previous.notice : undefined }));
      } catch (error) {
        if (!stopped) setState((previous) => ({ scope,
          links: previous?.scope === scope ? previous.links : knownLinks, notice: explain(error) }));
      }
    }).catch(() => {});
    return () => { stopped = true; };
  }, [revision, scope, snapshot]);

  async function act(kind: 'add' | 'open', key: string) {
    const port = deviceCalendar;
    if (!port || !scope || working.current) return;
    working.current = true;
    setBusy(true);
    try {
      await queueCalendarWork(async () => {
        if (currentScope.current !== scope) return;
        if (!await port.permission(true)) throw new CalendarError('permission');
        if (currentScope.current !== scope) return;
        // Check SQL-backed state after the permission dialog, not the cached notification or card.
        const fresh = await refresh();
        if (currentScope.current !== scope) return;
        if (!fresh || fresh.data.scheduleProblem) throw new CalendarError('unavailable');
        if (reminderScope(origin, fresh) !== scope) throw new CalendarError('changed');
        if (kind === 'add') {
          const entry = calendarEntry(fresh, key);
          if (!entry) throw new CalendarError('changed');
          await addCalendarEntry(port, scope, entry);
        }
        const links = await syncCalendar(port, scope, fresh);
        if (kind === 'open') {
          const link = links.find((item) => item.key === key);
          if (!link) throw new CalendarError('changed');
          await port.open(link);
        }
        if (currentScope.current === scope) setState({ scope, links,
          notice: kind === 'add' ? { key, title: 'Tu turno ya está en el calendario',
            body: 'Lo vas a encontrar en el calendario Premium Barber.' } : undefined });
      });
    } catch (error) {
      if (currentScope.current === scope) setState((previous) => ({ scope,
        links: previous?.scope === scope ? previous.links : [], notice: { ...explain(error), key } }));
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  return <CalendarContext.Provider value={{ supported: deviceCalendar !== null, busy,
    links: current?.links ?? [], notice: current?.notice,
    add: (key) => act('add', key), open: (key) => act('open', key),
    retry: () => { setRevision((value) => value + 1); void refresh(); },
    openSettings: async () => {
      try { await deviceCalendar?.openSettings(); }
      catch { if (scope) setState({ scope, links: current?.links ?? [], notice: explain(null) }); }
    },
  }}>{children}</CalendarContext.Provider>;
}

export function useCalendar() {
  const value = useContext(CalendarContext);
  if (!value) throw new Error('El contexto de calendario no está disponible.');
  return value;
}
