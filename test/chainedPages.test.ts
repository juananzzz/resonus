import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { chainedPages } from '@/lib/chainedPages';

const lists: Record<string, string[]> = {
  a: Array.from({ length: 7 }, (_, i) => `a${i}`),
  b: [],
  c: Array.from({ length: 5 }, (_, i) => `c${i}`),
  d: Array.from({ length: 3 }, (_, i) => `d${i}`),
};
const whole = Object.values(lists).flat();
const one = async (id: string, count: number, offset: number) => lists[id].slice(offset, offset + count);

describe('chainedPages', () => {
  it('gives every item once, whatever the size of the page', async () => {
    for (const size of [1, 2, 3, 4, 7, 10, 15, 50]) {
      const page = chainedPages<string>();
      const out: string[] = [];
      for (;;) {
        const got = await page('x', Object.keys(lists), size, out.length, one);
        out.push(...got);
        if (got.length < size) break;
      }
      assert.deepEqual(out, whole);
    }
  });

  it('starts in the middle without having seen what came before', async () => {
    for (let offset = 0; offset < whole.length; offset++) {
      const got = await chainedPages<string>()('x', Object.keys(lists), 4, offset, one);
      assert.deepEqual(got, whole.slice(offset, offset + 4));
    }
  });
});
