import Constants from 'expo-constants';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { detectApiOrigin, isLocalOnlyAddress, resolveApiOrigin } from '../catalog/config';
import { deviceReminders } from '../reminders/device';
import { queueReminderWork, reconcileReminders } from '../reminders/scheduler';
import { ApiError, createAgendaClient, describe } from './api';
import { roleHome } from './staff';
import { createStateReader } from './state-reader';
import type { Account, Appointment, LoginInput, Snapshot, StaffRole } from './types';

const locations = () => [Constants.expoConfig?.hostUri, Constants.expoGoConfig?.debuggerHost, Constants.linkingUri];
export const allowsAddress = (origin: string | null): origin is string =>
  !!origin && (Platform.OS === 'web' || !isLocalOnlyAddress(origin));

const ConnectionContext = createContext<{
  origin: string | null;
  detected: string | null;
  setOrigin: (address: string) => void;
} | null>(null);

export function AgendaProvider({ children }: { children: ReactNode }) {
  const detected = detectApiOrigin(...locations());
  const [origin, changeOrigin] = useState(() => {
    const value = resolveApiOrigin(process.env.EXPO_PUBLIC_API_URL, ...locations());
    return allowsAddress(value) ? value : detected;
  });
  const setOrigin = (address: string) => {
    const driver = deviceReminders;
    if (driver && address !== origin)
      void queueReminderWork(() => reconcileReminders(driver, null)).catch(() => {});
    changeOrigin(address);
  };
  return (
    <ConnectionContext.Provider value={{ origin, detected, setOrigin }}>
      <SessionScope key={origin ?? 'local-setup'} origin={origin}>{children}</SessionScope>
    </ConnectionContext.Provider>
  );
}

type AgendaClient = ReturnType<typeof createAgendaClient>;
type Agenda = {
  snapshot: Snapshot | null;
  busy: boolean;
  issue: string | null;
  refresh: () => Promise<Snapshot | null>;
  authenticate: (input: LoginInput & { name?: string }, expectedRole?: StaffRole) => Promise<Account>;
  logout: () => Promise<void>;
  recordAppointment: (item: Appointment) => void;
  client: AgendaClient | null;
};
const AgendaContext = createContext<Agenda | null>(null);
const signedOut: Snapshot = {
  user: null,
  data: { appointments: [], blocks: [], bookingBarbers: null, bookingServices: null, products: [], notifications: [] },
};

function SessionScope({ origin, children }: { origin: string | null; children: ReactNode }) {
  const client = useMemo(() => origin ? createAgendaClient(origin) : null, [origin]);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(!!origin);
  const [issue, setIssue] = useState<string | null>(null);
  const verifyingSession = useRef(false);
  const reader = useMemo(() => client ? createStateReader<Snapshot>(client.state, {
    start: () => { setIssue(null); setBusy(true); },
    success: setSnapshot,
    failure: (error) => setIssue(describe(error)),
    finish: () => setBusy(false),
  }) : null, [client]);
  const abortRefresh = () => reader?.cancel();
  const refresh = useCallback(() => verifyingSession.current
    ? Promise.resolve(null) : reader?.run() ?? Promise.resolve(null), [reader]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void refresh(); });
    return () => {
      active = false;
      reader?.cancel();
    };
  }, [reader, refresh]);

  async function authenticate(input: LoginInput & { name?: string }, expectedRole?: StaffRole) {
    if (!client) throw new ApiError('Primero conectá la app a Premium Barber.', 0);
    const account = await client.signIn(input);
    // The server cookie now belongs to this account. Never keep the previous
    // account's data or let a background read restore it during verification.
    verifyingSession.current = true;
    abortRefresh();
    setSnapshot(signedOut);
    setIssue(null);
    setBusy(true);
    try {
      if (!roleHome(account) || (expectedRole && expectedRole !== account.role)) {
        await logout();
        throw new ApiError('Esta cuenta no tiene el perfil necesario para entrar por este acceso.', 403);
      }
      const current = await client.state();
      if (current.user?.id !== account.id || current.user.role !== account.role || !roleHome(current.user)) {
        await logout();
        throw new ApiError('La API no pudo mantener la sesión. Revisá la conexión y volvé a iniciar sesión.', 0);
      }
      abortRefresh();
      setIssue(null);
      setSnapshot(current);
      return current.user;
    } catch (error) {
      const failure = error instanceof ApiError && error.status === 0
        ? new ApiError('No pudimos confirmar tu sesión. Revisá la conexión y volvé a iniciar sesión.', 0, 'auth.session_unverified')
        : error;
      setIssue(describe(failure));
      throw failure;
    } finally {
      verifyingSession.current = false;
      setBusy(false);
    }
  }

  async function logout() {
    if (!client) return;
    await client.signOut();
    abortRefresh();
    setSnapshot(signedOut);
    await refresh();
  }

  function recordAppointment(item: Appointment) {
    abortRefresh();
    setBusy(false);
    setSnapshot((current) => {
      if (!current || current.user?.role !== 'client' || !current.user.active || item.userId !== current.user.id)
        return current;
      const appointments = [...current.data.appointments.filter(({ id }) => id !== item.id), item];
      return { ...current, data: { ...current.data, appointments } };
    });
  }

  return (
    <AgendaContext.Provider value={{ snapshot, busy, issue, refresh, authenticate, logout, recordAppointment, client }}>
      {children}
    </AgendaContext.Provider>
  );
}

export function useConnection() {
  const value = useContext(ConnectionContext);
  if (!value) throw new Error('Contexto de conexión no disponible.');
  return value;
}

export function useAgenda() {
  const value = useContext(AgendaContext);
  if (!value) throw new Error('Contexto de agenda no disponible.');
  return value;
}
