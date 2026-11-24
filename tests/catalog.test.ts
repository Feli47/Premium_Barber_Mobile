import assert from 'node:assert/strict';
import { createServer, type RequestListener } from 'node:http';
import { test, type TestContext } from 'node:test';

import { detectApiOrigin, isLocalOnlyAddress, normalizeApiOrigin, readConnectionAddress, resolveApiOrigin } from '../src/catalog/config.ts';
import { CatalogError, describeCatalogError, formatPrice, getServices } from '../src/catalog/services.ts';

const services = [
  { idServicio: 2, nombre: 'Corte clásico', precioActual: 650, duracionMinutos: 30, cuentaComoCorte: true },
  { idServicio: 9, nombre: 'Barba y perfilado', precioActual: 490.5, duracionMinutos: 25, cuentaComoCorte: false },
];

async function listen(t: TestContext, handler: RequestListener): Promise<string> {
  const server = createServer(handler);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => {
    server.closeAllConnections();
    return new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const address = server.address();
  assert(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
}

test('derives the HTTP address from Expo LAN or uses the configured origin', () => {
  assert.equal(resolveApiOrigin(undefined, '192.168.1.25:8081'), 'http://192.168.1.25:5123');
  assert.equal(resolveApiOrigin(undefined, '10.1.0.7:8081'), 'http://10.1.0.7:5123');
  assert.equal(resolveApiOrigin('HTTPS://CATALOGO.LOCAL/', '192.168.1.25:8081'), 'https://catalogo.local');
  assert.equal(resolveApiOrigin(undefined, 'localhost:8081'), null);
  assert.equal(resolveApiOrigin(undefined, 'tunnel.exp.direct:80'), null);
  assert.equal(resolveApiOrigin(undefined, '192.168.1.259:8081'), null);
});

test('the editable address rejects credentials, paths, query, invalid IPs and ports', () => {
  assert.equal(normalizeApiOrigin('  http://192.168.1.25:5123/  '), 'http://192.168.1.25:5123');
  for (const invalid of ['javascript:example.com', 'http://x@y.local', 'http://pc.local:65536',
    'http://pc.local:0', 'http://pc.local:abc', 'http://192.168.7.284', 'http://pc..local',
    'http://pc.local/api/servicios', 'http://pc.local?x=1', 'http://pc.local#c', 'http://pc.local\\foo']) {
    assert.equal(normalizeApiOrigin(invalid), null);
  }
});

test('accepts the real PC IP or the address copied from the browser; never treats the sample as a default', () => {
  assert.equal(readConnectionAddress(' 192.168.0.79 '), 'http://192.168.0.79:5123');
  assert.equal(readConnectionAddress('http://192.168.0.79:5123/api/servicios'), 'http://192.168.0.79:5123');
  assert.equal(readConnectionAddress('192.168.0.79:7004'), 'http://192.168.0.79:7004');
  assert.equal(readConnectionAddress('http://pc.local/api/otro'), null);
  assert.equal(isLocalOnlyAddress('http://127.0.0.1:5123'), true);
  assert.equal(isLocalOnlyAddress('http://0.0.0.0:5123'), true);
  assert.equal(isLocalOnlyAddress('http://192.168.0.79:5123'), false);
  assert.equal(resolveApiOrigin(undefined), null);
});

test('uses other Expo Go addresses when the first is missing, local-only or a tunnel', () => {
  assert.equal(detectApiOrigin(undefined, '127.0.0.1:8081', 'exp://192.168.0.79:8081/--/catalogo'), 'http://192.168.0.79:5123');
  assert.equal(detectApiOrigin('https://ab123.exp.direct/--/'), null);
  assert.equal(resolveApiOrigin('URL_DE_EJEMPLO:1234', '172.20.2.51:8081'), 'http://172.20.2.51:5123');
});

test('reads the same public API fields, without sending a login or making a write', async (t) => {
  const origin = await listen(t, (request, response) => {
    assert.equal(request.method, 'GET');
    assert.equal(request.url, '/api/servicios');
    assert.equal(request.headers.accept, 'application/json');
    assert.equal(request.headers.authorization, undefined);
    assert.equal(request.headers.cookie, undefined);
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(services));
  });

  assert.deepEqual(await getServices(origin), services);
  assert.equal(formatPrice(services[0]!.precioActual), '$ 650');
  assert.equal(formatPrice(services[1]!.precioActual), '$ 490,50');
});

test('distinguishes a real empty catalogue from a successful HTML redirect or wrong JSON', async (t) => {
  let mode = 'empty';
  const origin = await listen(t, (_, response) => {
    if (mode === 'html') {
      response.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>Iniciá sesión</title>');
      return;
    }
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(
      mode === 'empty' ? '[]' : JSON.stringify(mode === 'duplicate' ? [services[0], services[0]] : { data: services }),
    );
  });
  assert.deepEqual(await getServices(origin), []);
  for (const mismatch of ['html', 'json', 'duplicate']) {
    mode = mismatch;
    await assert.rejects(getServices(origin), { name: 'CatalogError', kind: 'response' });
  }
});

test('offers a useful response when SQL is unavailable and retries without a restart', async (t) => {
  let available = false;
  const origin = await listen(t, (_, response) => {
    response.writeHead(available ? 200 : 503, { 'Content-Type': 'application/json' })
      .end(available ? JSON.stringify(services) : '{}');
  });
  await assert.rejects(getServices(origin), (error) =>
    error instanceof CatalogError && error.kind === 'unavailable'
    && describeCatalogError(error).detail.includes('SQL Server'));
  available = true;
  assert.deepEqual(await getServices(origin), services);
});

test('identifies missing SQL configuration separately from the server being unreachable', async (t) => {
  const origin = await listen(t, (_, response) => {
    response.writeHead(503, { 'Content-Type': 'application/problem+json; charset=utf-8' })
      .end(JSON.stringify({ code: 'booking_catalog.not_configured', detail: 'internal detail' }));
  });

  await assert.rejects(getServices(origin), (error) =>
    error instanceof CatalogError && error.kind === 'configuration' && error.status === 503
    && describeCatalogError(error).detail.includes('PremiumBarber')
    && !describeCatalogError(error).detail.includes('internal detail'));
});

test('times out when a server starts but does not finish its response', async (t) => {
  const origin = await listen(t, (_, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.write('[');
  });
  await assert.rejects(getServices(origin, { timeoutMs: 75 }), { name: 'CatalogError', kind: 'timeout' });
});

test('cancels a previous request when switching addresses or exiting the screen', async (t) => {
  let signalRequestStarted: () => void = () => {};
  const requested = new Promise<void>((resolve) => { signalRequestStarted = resolve; });
  const origin = await listen(t, (_, response) => {
    signalRequestStarted();
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.write('[');
  });
  const controller = new AbortController();
  const requestedCatalog = getServices(origin, { signal: controller.signal });
  const rejected = assert.rejects(requestedCatalog, { name: 'CatalogError', kind: 'cancelled' });
  await requested;
  controller.abort();
  await rejected;
});
