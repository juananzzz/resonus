import assert from 'node:assert/strict';
import { test } from 'node:test';

import { heardBefore } from '@/lib/heardBefore';

const end = Date.parse('2027-01-01T00:00:00Z');
const jan = Date.parse('2027-01-03T12:00:00Z');

test('a favorite played again in January still counts for the year before', () => {
  assert.equal(heardBefore({ playCount: 40, created: '2024-05-01T00:00:00Z' }, jan, end), true);
  assert.equal(heardBefore({ playCount: 40 }, jan, end), true);
});

test('a song only heard in January does not', () => {
  assert.equal(heardBefore({ playCount: 1, created: '2024-05-01T00:00:00Z' }, jan, end), false);
  assert.equal(heardBefore({ playCount: 9, created: '2027-01-02T00:00:00Z' }, jan, end), false);
});

test('a play inside the year always counts', () => {
  assert.equal(heardBefore({ playCount: 1 }, end - 1, end), true);
});
