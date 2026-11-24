import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { findLanAddresses, findServerProject, waitForCatalog } from '../tools/probar-lan.mjs';

test('offers only real private IPv4 interfaces and leaves the choice visible if more than one is present', () => {
  const ip = (address, family = 'IPv4', internal = false) => ({ address, family, internal });

  const found = findLanAddresses({
    WiFi: [ip('192.168.0.79'), ip('::1', 'IPv6')],
    loopback: [ip('127.0.0.1', 'IPv4', true)],
    appliance: [ip('169.254.8.2'), ip('203.0.113.10')],
    ethernet: [ip('10.0.2.14', 4)],
  });

  assert.deepEqual(found, [{ name: 'WiFi', address: '192.168.0.79' }, { name: 'ethernet', address: '10.0.2.14' }]);
});

test('finds the existing ASP.NET project from a folder, solution or project path containing spaces', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'Barber dev '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const server = join(root, 'Server');
  const project = join(server, 'PremiumBarber.Server.csproj');
  await mkdir(server);
  await writeFile(project, '');
  assert.equal(findServerProject(root), project);
  assert.equal(findServerProject(join(root, 'PremiumBarber.slnx')), project);
  assert.equal(findServerProject(`"${server}"`), project);
  assert.equal(findServerProject(project), project);
  assert.equal(findServerProject(join(root, 'elsewhere')), undefined);
});

test('LAN launcher waits for a real catalog and stops on an actionable SQL error', async (t) => {
  let status = 200;
  const server = createServer((request, response) => {
    assert.equal(request.url, '/api/servicios');
    const problem = { code: 'booking_catalog.not_configured' };
    const catalog = [{ idServicio: 1, nombre: 'Corte', precioActual: 690, duracionMinutos: 30, cuentaComoCorte: true }];
    response.writeHead(status, {
      'Content-Type': status === 200 ? 'application/json' : 'application/problem+json',
    }).end(JSON.stringify(status === 200 ? catalog : problem));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await waitForCatalog(origin, { maxMs: 1000 }))[0].nombre, 'Corte');
  status = 503;
  await assert.rejects(waitForCatalog(origin, { maxMs: 1000 }), { kind: 'configuration', status: 503 });
});
