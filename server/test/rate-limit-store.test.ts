import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DB_HOST ??= 'test';
process.env.DB_USER ??= 'test';
process.env.DB_PASSWORD ??= 'test';
process.env.DB_NAME ??= 'test';

const { InMemoryRateLimitStore } = await import('../src/modules/sales-canvas/shared.js');

test('InMemoryRateLimitStore preserves map semantics needed by authRate', () => {
  const store = new InMemoryRateLimitStore();
  assert.equal(store.size, 0);
  store.set('login:127.0.0.1', { count: 1, resetAt: 123 });
  assert.deepEqual(store.get('login:127.0.0.1'), { count: 1, resetAt: 123 });
  assert.equal(store.size, 1);
  store.set('login:127.0.0.1', { count: 2, resetAt: 123 });
  assert.deepEqual([...store.entries()], [['login:127.0.0.1', { count: 2, resetAt: 123 }]]);
  assert.equal(store.delete('login:127.0.0.1'), true);
  assert.equal(store.delete('login:127.0.0.1'), false);
  assert.equal(store.size, 0);
});
