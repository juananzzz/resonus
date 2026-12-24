import assert from 'node:assert/strict';
import { test } from 'node:test';

import { oneAtATime } from '../src/lib/oneAtATime';

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

test('two asking for the same thing at once do it once', async () => {
  const one = oneAtATime();
  let runs = 0;
  const work = async () => {
    runs++;
    await pause(5);
  };
  assert.deepEqual(await Promise.all([one.run('a', work), one.run('a', work)]), ['ran', 'shared']);
  assert.equal(runs, 1);
});

test('when the one under way fails, the one waiting does it itself, alone', async () => {
  const one = oneAtATime();
  let now = 0;
  let most = 0;
  const good = async () => {
    most = Math.max(most, ++now);
    await pause(5);
    now--;
  };
  const stopped = one.run('a', async () => {
    await pause(5);
    throw new Error('stopped');
  });
  const others = [one.run('a', good), one.run('a', good)];
  await assert.rejects(stopped);
  assert.deepEqual(await Promise.all(others), ['ran', 'shared']);
  assert.equal(most, 1);
});

test('different things do not wait for each other, and a finished one can run again', async () => {
  const one = oneAtATime();
  assert.deepEqual(
    await Promise.all([one.run('a', () => pause(5)), one.run('b', () => pause(5))]),
    ['ran', 'ran'],
  );
  assert.equal(await one.run('a', () => pause(1)), 'ran');
});
