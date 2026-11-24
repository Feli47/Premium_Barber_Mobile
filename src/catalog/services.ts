import { servicesPath } from './config.ts';

export type BarberService = {
  idServicio: number;
  nombre: string;
  precioActual: number;
  duracionMinutos: number;
  cuentaComoCorte: boolean;
};

type CatalogErrorKind = 'cancelled' | 'network' | 'timeout' | 'configuration' | 'unavailable' | 'server' | 'response';

export class CatalogError extends Error {
  readonly kind: CatalogErrorKind;

  readonly status?: number;

  constructor(kind: CatalogErrorKind, status?: number) {
    super(kind);
    this.name = 'CatalogError';
    this.kind = kind;
    this.status = status;
  }
}

export function describeCatalogError(error: unknown) {
  const kind = error instanceof CatalogError ? error.kind : 'server';

  switch (kind) {
    case 'network':
      return {
        title: 'No llegamos al servidor',
        detail: 'Comprobá que la API escuche en la IP de tu PC y que ambos dispositivos estén en la misma red.',
      };
    case 'timeout':
      return {
        title: 'La consulta demoró más de lo esperado',
        detail: 'Comprobá que el servidor esté en ejecución y volvé a intentar.',
      };
    case 'configuration':
      return {
        title: 'La API abrió, pero le falta configurar SQL Server',
        detail: 'En la PC, revisá la conexión PremiumBarber del proyecto Server y volvé a intentar.',
      };
    case 'unavailable':
      return {
        title: 'El catálogo no está disponible por ahora',
        detail: 'Revisá que el servidor pueda conectarse a SQL Server y volvé a intentar.',
      };
    case 'response':
      return {
        title: 'Esa respuesta no parece ser el catálogo',
        detail: 'Revisá que la dirección corresponda a tu servidor ASP.NET y que pueda abrir la ruta del catálogo.',
      };
    default:
      return {
        title: 'No pudimos cargar los servicios',
        detail: 'Probá actualizar. Si vuelve a pasar, revisá el servidor de Premium Barber.',
      };
  }
}

function isService(value: unknown): value is BarberService {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const item = value as Record<string, unknown>;
  return (
    typeof item.idServicio === 'number' &&
    Number.isSafeInteger(item.idServicio) &&
    item.idServicio > 0 &&
    typeof item.nombre === 'string' &&
    item.nombre.trim().length > 0 &&
    typeof item.precioActual === 'number' &&
    Number.isFinite(item.precioActual) &&
    item.precioActual >= 0 &&
    typeof item.duracionMinutos === 'number' &&
    Number.isSafeInteger(item.duracionMinutos) &&
    item.duracionMinutos > 0 &&
    typeof item.cuentaComoCorte === 'boolean'
  );
}

function readServices(value: unknown): BarberService[] {
  if (!Array.isArray(value) || !value.every(isService)) {
    throw new CatalogError('response');
  }
  if (new Set(value.map((item) => item.idServicio)).size !== value.length) {
    throw new CatalogError('response');
  }

  return value;
}

type RequestOptions = { signal?: AbortSignal; timeoutMs?: number; fetcher?: typeof fetch };

export async function getServices(
  origin: string,
  { signal, timeoutMs = 10000, fetcher = fetch }: RequestOptions = {},
): Promise<BarberService[]> {
  if (signal?.aborted) {
    throw new CatalogError('cancelled');
  }

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    abort();
  }, timeoutMs);

  try {
    const response = await fetcher(`${origin}${servicesPath}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      signal: controller.signal,
    });

    if (response.status === 503) {
      let code: unknown;
      if (response.headers.get('content-type')?.toLowerCase().includes('application/problem+json')) {
        const problem = await response.json().catch(() => null) as { code?: unknown } | null;
        code = problem?.code;
      }
      const configMissing = code === 'booking_catalog.not_configured' || code === 'booking_catalog.invalid_configuration';
      throw new CatalogError(configMissing ? 'configuration' : 'unavailable', response.status);
    }
    if ([401, 403, 404].includes(response.status)) {
      throw new CatalogError('response', response.status);
    }
    if (!response.ok) {
      throw new CatalogError('server', response.status);
    }
    if (!response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
      throw new CatalogError('response');
    }

    // Read the whole body while the request can still time out or be cancelled.
    const body = await response.text();
    try {
      return readServices(JSON.parse(body) as unknown);
    } catch {
      throw new CatalogError('response');
    }
  } catch (error) {
    if (signal?.aborted) {
      throw new CatalogError('cancelled');
    }
    if (timedOut) {
      throw new CatalogError('timeout');
    }
    if (error instanceof CatalogError) {
      throw error;
    }
    throw new CatalogError('network');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export function formatPrice(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  const number = new Intl.NumberFormat('es-UY', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
  return `$ ${number}`;
}
