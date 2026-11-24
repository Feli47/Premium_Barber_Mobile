import type { Account, AnalyticsReport, Appointment, BarberResults, Block, DateWindow, LoginInput, MetricRow, Problem, ReportPeriod, Reservation, Selection, Snapshot, StaffRole, WalkIn } from './types.ts';

export const connectMessage = 'Revisá la conexión con Premium Barber y volvé a intentar.';
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly hint?: string;
  constructor(message: string, status: number, code?: string, hint?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.hint = hint;
  }
}

export function describe(error: unknown): string {
  return error instanceof ApiError ? [error.message, error.hint].filter(Boolean).join(' ') : connectMessage;
}

export function problemText(problem: Problem | null | undefined) {
  return problem ? [problem.message ?? problem.detail ?? problem.title, problem.action].filter(Boolean).join(' ') || connectMessage : null;
}

function isAccount(value: unknown): value is Account {
  const item = value as Account | null;
  return !!item && typeof item.id === 'string' && typeof item.name === 'string'
    && typeof item.email === 'string' && typeof item.role === 'string' && typeof item.active === 'boolean';
}

function isSnapshot(value: unknown): value is Snapshot {
  const state = value as Snapshot | null;
  return !!state && (state.user === null || isAccount(state.user)) && !!state.data
    && Array.isArray(state.data.appointments) && Array.isArray(state.data.blocks)
    && Array.isArray(state.data.products) && Array.isArray(state.data.notifications)
    && (state.data.bookingBarbers === null || Array.isArray(state.data.bookingBarbers))
    && (state.data.bookingServices === null || Array.isArray(state.data.bookingServices));
}

function isAppointment(value: unknown): value is Appointment {
  const item = value as Appointment | null;
  return !!item && typeof item.id === 'string' && !!item.id && typeof item.userId === 'string'
    && typeof item.date === 'string' && typeof item.time === 'string'
    && typeof item.serviceId === 'string' && typeof item.serviceName === 'string'
    && typeof item.barberId === 'string' && typeof item.status === 'string' && typeof item.price === 'number'
    && typeof item.assignedRandom === 'boolean';
}

function isMetric(value: unknown): value is MetricRow {
  const row = value as MetricRow | null;
  return !!row && typeof row.key === 'string' && typeof row.label === 'string'
    && Number.isFinite(row.count) && Number.isFinite(row.amount);
}

function isDateWindow(value: unknown): value is DateWindow {
  const row = value as DateWindow | null;
  const validDate = (date: unknown) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && Number.isFinite(Date.parse(date));
  return !!row && validDate(row.start) && validDate(row.end) && Number.isFinite(row.count);
}

function isAnalyticsReport(value: unknown): value is AnalyticsReport {
  const report = value as AnalyticsReport | null;
  if (!report) return false;
  return [report.totalIncome, report.cuts, report.completedServices, report.serviceIncome, report.productIncome,
    report.salesCount, report.productUnits, report.cancellationCount, report.reservationCount, report.windowDays].every(Number.isFinite)
    && [report.incomeByBarber, report.incomeByProduct, report.cancellationsByBarber, report.cancellationsByWeekday,
      report.cancellationsByDate, report.cancellationsByTime, report.reservationsByTime, report.peakReservationDays]
      .every((rows) => Array.isArray(rows) && rows.every(isMetric))
    && Array.isArray(report.peakWindows) && report.peakWindows.every(isDateWindow);
}

export function createAgendaClient(origin: string, fetcher: typeof fetch = fetch) {
  async function request(path: string, options: { method?: 'POST'; body?: object; signal?: AbortSignal; empty?: boolean } = {}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    if (options.signal?.aborted) abort();
    const timer = setTimeout(abort, 20000);
    try {
      const response = await fetcher(`${origin}${path}`, {
        credentials: 'include',
        method: options.method ?? 'GET',
        headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });
      if (response.ok && options.empty) return undefined;
      const json = response.headers.get('content-type')?.toLowerCase().includes('json')
        ? await response.json().catch(() => null) as unknown : null;
      if (controller.signal.aborted) throw new ApiError(connectMessage, 0);
      if (!response.ok) {
        const failure = json as Problem | null;
        const message = failure?.message ?? failure?.detail;
        const fallback = response.status === 401 ? 'Iniciá sesión para continuar.'
          : response.status === 403 ? 'Tu cuenta no tiene acceso a esta acción.' : connectMessage;
        throw new ApiError(typeof message === 'string' ? message : fallback, response.status,
          typeof failure?.code === 'string' ? failure.code : undefined,
          typeof failure?.action === 'string' ? failure.action : undefined);
      }
      return json;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(connectMessage, 0);
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
    }
  }

  const reportPath = ({ from, to }: ReportPeriod) => `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

  return {
    async state(signal?: AbortSignal) {
      const payload = await request('/api/state', { signal });
      if (!isSnapshot(payload)) throw new ApiError('La API no devolvió los datos de la agenda.', 502);
      return payload;
    },
    async signIn(input: LoginInput & { name?: string }) {
      const payload = await request(input.name === undefined ? '/api/auth/login' : '/api/auth/register', { method: 'POST', body: input });
      if (!isAccount(payload)) throw new ApiError('No pudimos confirmar el inicio de sesión.', 502);
      return payload;
    },
    signOut: () => request('/api/auth/logout', { method: 'POST', empty: true }),
    async book(input: Reservation) {
      const payload = await request('/api/appointments', { method: 'POST', body: input });
      if (!isAppointment(payload)) throw new ApiError('Revisá Mis turnos antes de volver a confirmar.', 502);
      return payload;
    },
    async walkIn(input: WalkIn) {
      const payload = await request('/api/barber/walk-ins', { method: 'POST', body: input });
      if (!isAppointment(payload)) throw new ApiError('Revisá la agenda antes de volver a registrar al cliente.', 502);
      return payload;
    },
    closeAppointment: (role: StaffRole, id: string, action: 'complete' | 'no-show') => request(
      `/api/${role}/appointments/${encodeURIComponent(id)}/${action}`, { method: 'POST', empty: true },
    ),
    addBlock: (input: Block) => request('/api/admin/blocks', { method: 'POST', body: input, empty: true }),
    removeBlock: (id: string) => request(`/api/admin/blocks/${encodeURIComponent(id)}/remove`, { method: 'POST', empty: true }),
    async barberResults(period: ReportPeriod, signal?: AbortSignal) {
      const payload = await request(`/api/barber/results?${reportPath(period)}`, { signal }) as BarberResults | null;
      if (!payload || typeof payload.services !== 'number' || typeof payload.income !== 'number')
        throw new ApiError('La API no devolvió tus resultados.', 502);
      return payload;
    },
    async adminReports(period: ReportPeriod, signal?: AbortSignal) {
      const payload = await request(`/api/admin/reports?${reportPath(period)}&windowDays=6`, { signal });
      if (!isAnalyticsReport(payload))
        throw new ApiError('La API no devolvió los reportes del equipo.', 502);
      return payload;
    },
    cancel: (id: string, expectedSelection: Selection) => request(
      `/api/appointments/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { expectedSelection }, empty: true },
    ),
  };
}
