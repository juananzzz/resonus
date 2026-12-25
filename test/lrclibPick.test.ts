import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pickLyrics } from '@/lib/lrclibPick';

const live = { duration: 300, syncedLyrics: '[00:20.00] Hello\n[00:25.00] there', plainLyrics: '' };
const studio = { duration: 201, syncedLyrics: '[00:10.00] Hello', plainLyrics: 'Hello' };

test('timed lyrics come from the recording of the same length', () => {
  assert.equal(pickLyrics([live, studio], 200), studio.syncedLyrics);
});

test('from another version, only the words', () => {
  assert.equal(pickLyrics([live], 200), 'Hello\nthere');
  assert.equal(pickLyrics([{ ...live, instrumental: true }], 200), null);
  assert.equal(pickLyrics([], 200), null);
});

test('without a length, the first with lyrics', () => {
  assert.equal(pickLyrics([{}, live, studio]), live.syncedLyrics);
});
