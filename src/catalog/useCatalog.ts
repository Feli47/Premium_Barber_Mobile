import { useCallback, useEffect, useRef, useState } from 'react';

import { type BarberService, CatalogError, describeCatalogError, getServices } from './services';

type CatalogState = {
  items: BarberService[] | null;
  busy: boolean;
  error: ReturnType<typeof describeCatalogError> | null;
};

const initial: CatalogState = { items: null, busy: false, error: null };

export function useCatalog(origin: string | null) {
  const [state, setState] = useState(initial);
  const latest = useRef<AbortController | null>(null);

  const load = useCallback(
    async (keepPrevious: boolean) => {
      latest.current?.abort();
      if (!origin) {
        setState(initial);
        return;
      }

      const request = new AbortController();
      latest.current = request;
      setState((previous) => ({
        items: keepPrevious ? previous.items : null,
        busy: true,
        error: null,
      }));

      try {
        const items = await getServices(origin, { signal: request.signal });
        if (latest.current === request) {
          setState({ items, busy: false, error: null });
        }
      } catch (error) {
        if (latest.current === request && !(error instanceof CatalogError && error.kind === 'cancelled')) {
          setState((previous) => ({ ...previous, busy: false, error: describeCatalogError(error) }));
        }
      } finally {
        if (latest.current === request) {
          latest.current = null;
        }
      }
    },
    [origin],
  );

  useEffect(() => {
    void load(false);
    return () => {
      const request = latest.current;
      latest.current = null;
      request?.abort();
    };
  }, [load]);

  return { ...state, refresh: () => load(true) };
}
