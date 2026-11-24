export const apiPort = 5123;

// Use the same host and port rules in Node and in the React Native URL polyfill.
function parseApiOrigin(value: string) {
  const input = value.trim().toLowerCase();
  const match = /^(https?):\/\/([a-z0-9.-]+)(?::(\d{1,5}))?\/?$/.exec(input);
  const protocol = match?.[1];
  const host = match?.[2];
  const port = match?.[3];

  if (!protocol || !host || host.length > 253) {
    return null;
  }

  const labels = host.split('.');
  const isIpv4 = /^[0-9.]+$/.test(host);
  const validHost = isIpv4
    ? labels.length === 4 && labels.every((label) => /^(0|[1-9]\d{0,2})$/.test(label) && Number(label) <= 255)
    : labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));

  if (!validHost || (port && (Number(port) < 1 || Number(port) > 65535))) {
    return null;
  }

  return { host, port, origin: `${protocol}://${host}${port ? `:${Number(port)}` : ''}` };
}

export function normalizeApiOrigin(value: string): string | null {
  return parseApiOrigin(value)?.origin ?? null;
}

export const servicesPath = '/api/servicios';

export function isPrivateIpv4(host: string) {
  return /^[0-9.]+$/.test(host) && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
    && parseApiOrigin(`http://${host}`) !== null;
}

export function isLocalOnlyAddress(value: string) {
  const host = parseApiOrigin(value)?.host;
  return host === 'localhost' || host === '0.0.0.0' || !!host?.startsWith('127.');
}

export function readConnectionAddress(value: string): string | null {
  const address = value.trim().replace(/\/api\/servicios\/?$/i, '');
  const hasScheme = /^https?:\/\//i.test(address);
  const parsed = parseApiOrigin(hasScheme ? address : `http://${address}`);
  if (!parsed) return null;

  return !hasScheme && !parsed.port ? `${parsed.origin}:${apiPort}` : parsed.origin;
}

export function detectApiOrigin(...expoLocations: (string | null | undefined)[]): string | null {
  for (const location of expoLocations) {
    const authority = location?.trim().replace(/^(exps?|https?):\/\//i, '').split(/[/?#]/u)[0];
    const host = authority ? parseApiOrigin(`http://${authority}`)?.host : null;

    // A tunnel, loopback or wildcard doesn't identify the PC on the same Wi-Fi.
    if (host && (isPrivateIpv4(host) || host.endsWith('.local'))) {
      return `http://${host}:${apiPort}`;
    }
  }
  return null;
}

export function resolveApiOrigin(
  configured: string | undefined,
  ...expoLocations: (string | null | undefined)[]
): string | null {
  return (configured && readConnectionAddress(configured)) || detectApiOrigin(...expoLocations);
}
