import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';

import { build } from 'esbuild';
import React, { act } from 'react';
import Renderer from 'react-test-renderer';

// Exercise the real provider and HTTP client; only the native boundary and
// transport are substituted. No generated test bundle is written to the app.
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../../src/agenda/context.tsx', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react/jsx-runtime'],
  plugins: [{
    name: 'session-native-boundary',
    setup(builder) {
      builder.onResolve({ filter: /^(expo-constants|react-native)$/ }, ({ path }) => ({ path, namespace: 'session-test' }));
      builder.onLoad({ filter: /.*/, namespace: 'session-test' }, ({ path }) => ({
        contents: path === 'react-native' ? "export const Platform = { OS: 'ios' };"
          : 'export default { expoConfig: null, expoGoConfig: null, linkingUri: null };',
      }));
    },
  }],
});
const module = { exports: {} };
runInThisContext(`(function(require, module, exports) { ${bundle.outputFiles[0].text}\n})`, {
  filename: 'premium-barber-session.test.cjs',
})(createRequire(import.meta.url), module, module.exports);
const { AgendaProvider, useAgenda } = module.exports;

export const A = { id: 'client-a', name: 'Cliente A', email: 'a@example.test', role: 'client', active: true };
export const B = { id: 'client-b', name: 'Cliente B', email: 'b@example.test', role: 'client', active: true };
export const admin = { ...A, id: 'admin', email: 'admin@example.test', role: 'admin' };
export const barber = { ...A, id: 'barber', email: 'barber@example.test', role: 'barber' };
export const credentials = (account) => ({ email: account.email, password: 'DemoTest123!' });
export const snapshot = (user) => ({
  user,
  data: {
    appointments: user ? [{ id: `turn-${user.id}`, userId: user.id, barberId: 'mateo', serviceId: 'corte',
      serviceName: 'Corte', date: '2026-12-03', time: '14:30', status: 'confirmed', price: 650, assignedRandom: false }] : [],
    blocks: user?.role === 'admin' ? [{ id: 'private-block' }] : [],
    notifications: user ? [{ id: `notice-${user.id}` }] : [],
    products: [], bookingBarbers: [], bookingServices: [],
  },
});

export function anonymous(state) {
  assert.equal(state.snapshot.user, null);
  for (const key of ['appointments', 'blocks', 'notifications']) assert.deepEqual(state.snapshot.data[key], []);
}

export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

export async function session(t, initialUser = null) {
  const previous = { fetch: globalThis.fetch, act: globalThis.IS_REACT_ACT_ENVIRONMENT, origin: process.env.EXPO_PUBLIC_API_URL };
  const api = { user: initialUser, stateError: false, loginError: false, logoutError: false,
    wrongPassword: false, stateQueue: [], stateCalls: 0 };
  let local;
  let tree;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  process.env.EXPO_PUBLIC_API_URL = 'http://192.168.99.2:5123';
  globalThis.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path === '/api/state') {
      api.stateCalls++;
      const queued = api.stateQueue.shift();
      if (queued) return queued(snapshot(api.user), options);
      if (api.stateError) throw new Error('simulated offline');
      return Response.json(snapshot(api.user));
    }
    if (path === '/api/auth/login' || path === '/api/auth/register') {
      if (api.loginError) throw new Error('simulated offline');
      if (api.wrongPassword) return Response.json({ message: 'El correo y la contraseña no coinciden.' }, { status: 401 });
      api.user = [A, B, admin, barber].find((account) => account.email === JSON.parse(options.body).email);
      assert.ok(api.user, 'The test must provide a known fixture account');
      return Response.json(api.user);
    }
    if (path === '/api/auth/logout') {
      if (api.logoutError) throw new Error('simulated offline');
      api.user = null;
      return new Response(null, { status: 200 });
    }
    throw new Error(`Unexpected request: ${path}`);
  };
  function Probe() { local = useAgenda(); return null; }
  t.after(async () => {
    try { if (tree) await act(async () => tree.unmount()); }
    finally {
      globalThis.fetch = previous.fetch;
      globalThis.IS_REACT_ACT_ENVIRONMENT = previous.act;
      if (previous.origin === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = previous.origin;
    }
  });
  await act(async () => { tree = Renderer.create(React.createElement(AgendaProvider, null, React.createElement(Probe))); });
  return {
    api, get state() { return local; },
    async action(run) {
      let value;
      let error;
      await act(async () => { try { value = await run(); } catch (caught) { error = caught; } });
      return { value, error };
    },
    async start(run) {
      let result;
      await act(async () => { result = run(); });
      return { result };
    },
  };
}
