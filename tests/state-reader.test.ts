import assert from 'node:assert/strict';
import test from 'node:test';

import { createStateReader } from '../src/agenda/state-reader.ts';

test('foreground, focus and calendar validation share one in-flight state request instead of aborting each other', async () => {
  let count = 0;
  let finish!: (value: string) => void;
  const seen: string[] = [];
  const reader = createStateReader(() => {
    count++;
    return new Promise<string>((resolve) => { finish = resolve; });
  }, { start() {}, success: (value) => seen.push(value), failure() {}, finish() {} });
  const first = reader.run();
  const second = reader.run();
  assert.equal(first, second);
  await Promise.resolve();
  assert.equal(count, 1);
  finish('fresh');
  assert.deepEqual(await Promise.all([first, second]), ['fresh', 'fresh']);
  assert.deepEqual(seen, ['fresh']);
});

test('a mutation or account change invalidates the old read so it cannot restore a cancelled turn or an old account', async () => {
  const pending: ((value: string) => void)[] = [];
  const signals: AbortSignal[] = [];
  const seen: string[] = [];
  const reader = createStateReader((signal) => {
    signals.push(signal);
    return new Promise<string>((resolve) => pending.push(resolve));
  }, { start() {}, success: (value) => seen.push(value), failure() {}, finish() {} });
  const old = reader.run();
  await Promise.resolve();
  reader.cancel();
  const fresh = reader.run();
  await Promise.resolve();
  pending[1]!('current-account');
  assert.equal(await fresh, 'current-account');
  pending[0]!('old-account');
  assert.equal(await old, null);
  assert.equal(signals[0]?.aborted, true);
  assert.deepEqual(seen, ['current-account']);
});

test('a failed state request finishes loading and allows a later retry', async () => {
  let attempts = 0;
  let failures = 0;
  let finished = 0;
  const reader = createStateReader(async () => {
    if (++attempts === 1) throw new Error('offline');
    return 'reconnected';
  }, { start() {}, success() {}, failure() { failures++; }, finish() { finished++; } });
  assert.equal(await reader.run(), null);
  assert.equal(await reader.run(), 'reconnected');
  assert.equal(failures, 1);
  assert.equal(finished, 2);
});
