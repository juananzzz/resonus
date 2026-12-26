import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pooled } from '@/lib/pooled';

test('keeps the order and never runs more than asked at once', async () => {
  let running = 0;
  let most = 0;
  const got = await pooled([5, 1, 4, 2, 3], 2, async (n) => {
    most = Math.max(most, ++running);
    await new Promise((r) => setTimeout(r, n));
    running--;
    return n * 10;
  });
  assert.equal(most, 2);
  assert.deepEqual(got.map((r) => (r.status === 'fulfilled' ? r.value : null)), [50, 10, 40, 20, 30]);
});

test('one that fails leaves the rest', async () => {
  const got = await pooled([1, 2, 3], 5, async (n) => {
    if (n === 2) throw new Error('no');
    return n;
  });
  assert.deepEqual(got.map((r) => r.status), ['fulfilled', 'rejected', 'fulfilled']);
  assert.deepEqual(await pooled([], 3, async () => 1), []);
});
