import assert from 'node:assert/strict';
import test from 'node:test';

import { A, B, admin, anonymous, barber, credentials, deferred, session, snapshot } from './helpers/session.mjs';

for (const account of [A, barber, admin]) {
  test(`verified ${account.role} can sign in and sign out`, async (t) => {
    const app = await session(t);
    const login = await app.action(() => app.state.authenticate(credentials(account)));
    assert.equal(login.error, undefined);
    assert.equal(login.value.id, account.id);
    assert.equal(app.state.snapshot.user.id, account.id);
    assert.equal(app.state.busy, false);
    assert.equal((await app.action(() => app.state.logout())).error, undefined);
    anonymous(app.state);
    assert.equal(app.api.user, null);
  });
}

test('accepted login followed by offline verification removes all previous private data', async (t) => {
  const app = await session(t, A);
  app.api.stateError = true;
  const { error } = await app.action(() => app.state.authenticate(credentials(B)));
  assert.equal(app.api.user.id, B.id);
  anonymous(app.state);
  assert.equal(error.code, 'auth.session_unverified');
  assert.equal(app.state.busy, false);
  assert.match(app.state.issue, /confirmar tu sesión/);
  app.api.stateError = false;
  assert.equal((await app.action(() => app.state.authenticate(credentials(B)))).error, undefined);
  assert.equal(app.state.snapshot.user.id, B.id);
  assert.ok(app.state.snapshot.data.appointments.every((item) => item.userId === B.id));
  assert.equal(app.state.issue, null);
});

test('an unverified account cannot retain the previous administrator identity or data', async (t) => {
  const app = await session(t, admin);
  app.api.stateError = true;
  assert.ok((await app.action(() => app.state.authenticate(credentials(B)))).error);
  anonymous(app.state);
  assert.equal(app.state.busy, false);
});

test('while verification is pending, old data is hidden and background refresh cannot bypass verification', async (t) => {
  const app = await session(t, A);
  const pending = deferred();
  app.api.stateQueue.push(() => pending.promise);
  const { result } = await app.start(() => app.state.authenticate(credentials(B)));
  anonymous(app.state);
  assert.equal(app.state.busy, true);
  const requests = app.api.stateCalls;
  assert.equal((await app.action(() => app.state.refresh())).value, null);
  assert.equal(app.api.stateCalls, requests);
  anonymous(app.state);
  const login = await app.action(async () => { pending.resolve(Response.json(snapshot(B))); return result; });
  assert.equal(login.error, undefined);
  assert.equal(app.state.snapshot.user.id, B.id);
  assert.equal(app.state.busy, false);
});

test('an old in-flight response cannot restore the previous account after a failed account change', async (t) => {
  const app = await session(t, A);
  const pending = deferred();
  app.api.stateQueue.push(() => pending.promise);
  const { result } = await app.start(() => app.state.refresh());
  app.api.stateError = true;
  assert.ok((await app.action(() => app.state.authenticate(credentials(B)))).error);
  anonymous(app.state);
  await app.action(async () => { pending.resolve(Response.json(snapshot(A))); return result; });
  anonymous(app.state);
  assert.equal(app.state.busy, false);
});

test('invalid credentials preserve an existing coherent session and allow another attempt', async (t) => {
  const app = await session(t, A);
  app.api.wrongPassword = true;
  assert.equal((await app.action(() => app.state.authenticate(credentials(B)))).error.status, 401);
  assert.equal(app.state.snapshot.user.id, A.id);
  assert.equal(app.api.user.id, A.id);
  app.api.wrongPassword = false;
  assert.equal((await app.action(() => app.state.authenticate(credentials(B)))).error, undefined);
  assert.equal(app.state.snapshot.user.id, B.id);
});

test('a connection failure before login acceptance keeps the unchanged server identity', async (t) => {
  const app = await session(t, A);
  app.api.loginError = true;
  assert.ok((await app.action(() => app.state.authenticate(credentials(B)))).error);
  assert.equal(app.state.snapshot.user.id, A.id);
  assert.equal(app.api.user.id, A.id);
  assert.equal(app.state.busy, false);
});

test('a demo access with the wrong role ends the rejected session', async (t) => {
  const app = await session(t, admin);
  assert.equal((await app.action(() => app.state.authenticate(credentials(A), 'barber'))).error.status, 403);
  anonymous(app.state);
  assert.equal(app.api.user, null);
  assert.equal(app.state.busy, false);
});

test('even a failed logout of a rejected role cannot restore the previous identity', async (t) => {
  const app = await session(t, admin);
  app.api.logoutError = true;
  assert.ok((await app.action(() => app.state.authenticate(credentials(A), 'barber'))).error);
  anonymous(app.state);
  assert.equal(app.state.busy, false);
});

for (const invalid of [A, { ...B, role: 'admin' }, { ...B, active: false }]) {
  test(`verification rejects a mismatched or inactive identity: ${invalid.id}/${invalid.role}/${invalid.active}`, async (t) => {
    const app = await session(t, A);
    app.api.stateQueue.push(() => Response.json(snapshot(invalid)));
    assert.ok((await app.action(() => app.state.authenticate(credentials(B)))).error);
    anonymous(app.state);
    assert.equal(app.api.user, null);
    assert.equal(app.state.busy, false);
  });
}

test('successful logout remains anonymous if the following reload fails', async (t) => {
  const app = await session(t, A);
  app.api.stateError = true;
  assert.equal((await app.action(() => app.state.logout())).error, undefined);
  anonymous(app.state);
  assert.equal(app.api.user, null);
  assert.equal(app.state.busy, false);
});

test('failed logout reports the failure and preserves the unchanged active identity', async (t) => {
  const app = await session(t, A);
  app.api.logoutError = true;
  assert.ok((await app.action(() => app.state.logout())).error);
  assert.equal(app.state.snapshot.user.id, A.id);
  assert.equal(app.api.user.id, A.id);
});

test('registration also clears the old identity before verifying the newly created account', async (t) => {
  const app = await session(t, A);
  app.api.stateError = true;
  assert.ok((await app.action(() => app.state.authenticate({ ...credentials(B), name: B.name }))).error);
  anonymous(app.state);
  assert.equal(app.api.user.id, B.id);
});
