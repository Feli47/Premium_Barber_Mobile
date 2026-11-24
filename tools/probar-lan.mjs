import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { request } from 'node:http';
import { networkInterfaces } from 'node:os';
import { createConnection } from 'node:net';
import { basename, dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Readable } from 'node:stream';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { apiPort, isPrivateIpv4, servicesPath } from '../src/catalog/config.ts';
import { CatalogError, describeCatalogError, getServices } from '../src/catalog/services.ts';

const mobileRoot = fileURLToPath(new URL('..', import.meta.url));
const projectName = 'PremiumBarber.Server.csproj';

export function findLanAddresses(interfaces) {
  const results = new Map();
  for (const [name, entries] of Object.entries(interfaces)) {
    for (const entry of entries ?? []) {
      if ((entry.family === 'IPv4' || entry.family === 4) && !entry.internal && isPrivateIpv4(entry.address)) {
        results.set(entry.address, { name, address: entry.address });
      }
    }
  }
  return [...results.values()];
}

export function findServerProject(input) {
  const path = resolve(input.trim().replace(/^["']|["']$/g, ''));
  const root = /\.slnx?$/i.test(path) ? dirname(path) : path;
  return [
    ...(basename(root).toLowerCase() === projectName.toLowerCase() ? [root] : []),
    resolve(root, 'Server', projectName),
    resolve(root, projectName),
  ].find(existsSync);
}

function ownedProcess(executable, args, options, name) {
  const child = spawn(executable, args, { ...options, stdio: 'inherit' });
  const stopped = new Promise((done) => {
    child.once('error', (error) => {
      done({ name, description: error.code === 'ENOENT'
        ? `No se encontró ${name}. Revisá que esté instalado y disponible en esta terminal.`
        : `No se pudo ejecutar ${name} (${error.code ?? 'error de inicio'}).` });
    });
    child.once('exit', (code, signal) => {
      done({ name, code, description: `${name} terminó (código ${code ?? signal ?? 'desconocido'}). Revisá su salida en la terminal.` });
    });
  });
  return { child, stopped };
}

function hasListener(host) {
  return new Promise((done) => {
    const socket = createConnection({ host, port: apiPort, timeout: 500 });
    const close = (listening) => { socket.destroy(); done(listening); };
    socket.once('connect', () => close(true));
    socket.once('error', () => close(false));
    socket.once('timeout', () => close(false));
  });
}

function requestLocalCatalog(url, { signal }) {
  // A LAN probe should go straight to the chosen PC, even if npm uses a web proxy.
  return new Promise((resolve, reject) => {
    const req = request(url, { agent: false, signal, headers: { Accept: 'application/json' } }, (response) => {
      const status = response.statusCode;
      const headers = new Headers();
      for (const [name, value] of Object.entries(response.headers)) {
        if (typeof value === 'string') headers.set(name, value);
        else for (const part of value ?? []) headers.append(name, part);
      }
      const body = [204, 205, 304].includes(status) ? null : Readable.toWeb(response);
      if (!body) response.resume();
      resolve(new Response(body, { status, headers }));
    });
    req.once('error', reject);
    req.end();
  });
}

export async function waitForCatalog(origin, { signal, maxMs = 120_000, pollMs = 700 } = {}) {
  const until = Date.now() + maxMs;
  do {
    const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, until - Date.now()))])
      : AbortSignal.timeout(Math.max(1, until - Date.now()));
    try {
      return await getServices(origin, { signal: requestSignal, timeoutMs: 35_000, fetcher: requestLocalCatalog });
    } catch (error) {
      if (!(error instanceof CatalogError) || error.kind !== 'network') {
        if (requestSignal.aborted && !signal?.aborted) break;
        throw error;
      }
    }
    await wait(Math.max(0, Math.min(pollMs, until - Date.now())), undefined, { signal });
  } while (Date.now() < until);

  throw new Error(`La API no respondió en ${origin}. Revisá las líneas «Now listening on» en la terminal.`);
}

async function chooseSettings(args) {
  const expo = resolve(mobileRoot, 'node_modules', 'expo', 'bin', 'cli');
  if (!existsSync(expo)) throw new Error('Ejecutá npm ci en la carpeta móvil antes de iniciar la prueba.');

  let addresses;
  try {
    addresses = findLanAddresses(networkInterfaces());
  } catch {
    throw new Error('Esta terminal no pudo leer las interfaces de red. Probá la opción manual del README desde tu PC.');
  }
  if (addresses.length === 0) {
    throw new Error('No se encontró una IPv4 privada en esta PC. Conectala a la misma red local que el celular.');
  }

  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const [projectArg, ipArg] = args;
    const knownFolders = ['..', '../Premium_Barber', '../Premium_Barber_Agenda'];
    let project = projectArg ? findServerProject(projectArg)
      : knownFolders.map((folder) => findServerProject(resolve(mobileRoot, folder))).find(Boolean);
    if (!project && !projectArg) {
      const folder = await terminal.question('Pegá la ruta de la carpeta de tu proyecto ASP.NET (la que contiene Server): ');
      project = findServerProject(folder);
    }
    if (!project) throw new Error(`No se encontró ${projectName}. Indicá la carpeta de la solución o Server.`);

    let selected = ipArg ? addresses.find((option) => option.address === ipArg)
      : addresses.length === 1 ? addresses[0] : null;
    if (!selected && !ipArg) {
      console.log('Redes de esta PC:');
      addresses.forEach(({ name, address }, index) => console.log(`  ${index + 1}. ${name}: ${address}`));
      const answer = await terminal.question('Elegí el número de la red Wi-Fi o Ethernet que comparte el celular: ');
      selected = addresses[Number(answer.trim()) - 1];
    }
    if (!selected) throw new Error('Elegí una de las IPv4 privadas activas de esta PC.');

    return { expo, project, host: selected.address };
  } finally {
    terminal.close();
  }
}

export async function startLan({ expo, project, host }) {
  const origin = `http://${host}:${apiPort}`;
  const local = `http://localhost:${apiPort}`;

  if ((await Promise.all(['127.0.0.1', '::1', host].map(hasListener))).some(Boolean)) {
    throw new Error(`El puerto ${apiPort} ya está en uso. Detené PremiumBarber.Server en Visual Studio y volvé a ejecutar la prueba.`);
  }

  const cancel = new AbortController();
  const abort = () => cancel.abort();
  process.on('SIGINT', abort);
  process.on('SIGTERM', abort);
  const finish = new Promise((done) => cancel.signal.addEventListener('abort', () => done(null), { once: true }));
  const api = ownedProcess('dotnet', [
    'run', '--project', project, '--no-launch-profile', '--', '--urls', `${local};${origin}`,
  ], {
    cwd: dirname(project),
    env: { ...process.env, ASPNETCORE_ENVIRONMENT: 'Development', DOTNET_ENVIRONMENT: 'Development' },
  }, 'la API de ASP.NET');

  let dev;
  try {
    console.log(`\nComprobando el catálogo en ${origin}${servicesPath}…\n`);
    const services = await Promise.race([
      waitForCatalog(origin, { signal: cancel.signal }),
      api.stopped.then(({ description }) => { throw new Error(description); }),
      finish,
    ]);
    if (!services || cancel.signal.aborted) return;

    console.log(services.length === 0
      ? '\nLa API responde, pero el catálogo no tiene servicios activos.'
      : `\nCatálogo conectado: ${services.length} servicio(s).`);
    console.log(`Si el celular no conecta, abrí ${origin}${servicesPath} en su navegador.\n`);

    const expoEnv = {
      ...process.env,
      EXPO_PUBLIC_DEMO_ACCESS: '1',
      EXPO_PUBLIC_API_URL: origin,
      REACT_NATIVE_PACKAGER_HOSTNAME: host,
    };
    delete expoEnv.EXPO_PACKAGER_PROXY_URL;
    dev = ownedProcess(process.execPath, [expo, 'start', '--lan', '--go'], {
      cwd: mobileRoot, env: expoEnv,
    }, 'Expo');

    const reason = await Promise.race([api.stopped, dev.stopped, finish]);
    if (reason && !cancel.signal.aborted && (reason.name !== 'Expo' || reason.code !== 0)) {
      throw new Error(reason.description);
    }
  } catch (error) {
    if (!cancel.signal.aborted) throw error;
  } finally {
    cancel.abort();
    if (api.child.exitCode === null) api.child.kill();
    if (dev && dev.child.exitCode === null) dev.child.kill();
    process.off('SIGINT', abort);
    process.off('SIGTERM', abort);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  chooseSettings(process.argv.slice(2)).then(startLan).catch((error) => {
    const message = error instanceof CatalogError ? describeCatalogError(error) : null;
    console.error(`\n${message ? `${message.title}. ${message.detail}` : error.message}`);
    process.exitCode = 1;
  });
}
