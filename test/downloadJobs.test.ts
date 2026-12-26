import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type DownloadJob, jobAfter, parseJobs, planDownload } from '../src/lib/downloadJobs';

const job = {
  key: 'playlist:p',
  title: 'P',
  songs: [
    { id: 'a', title: 'A', albumId: 'x' },
    { id: 'b', title: 'B', albumId: 'y' },
  ],
  albums: [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }],
} as unknown as DownloadJob;
const end = { stopped: false, cutShort: false, failed: new Set<string>() };

test('a download that finished or was stopped owes nothing', () => {
  assert.equal(jobAfter(job, end), null);
  assert.equal(jobAfter(job, { ...end, stopped: true, failed: new Set(['a']) }), null);
});

test('one with failures keeps only those songs and their albums', () => {
  const left = jobAfter(job, { ...end, failed: new Set(['b']) });
  assert.deepEqual(left?.songs.map((s) => s.id), ['b']);
  assert.deepEqual(left?.albums.map((a) => a.id), ['y']);
  assert.equal(left?.failed, true);
});

test('one cut short stays whole and is not a failure, even a retried one', () => {
  const left = jobAfter({ ...job, failed: true }, { ...end, cutShort: true, failed: new Set(['b']) });
  assert.equal(left?.songs.length, 2);
  assert.equal(left?.failed, undefined);
});

test('reading back survives a broken file and odd entries', () => {
  assert.deepEqual(parseJobs('[{"key":"x"'), {});
  assert.deepEqual(parseJobs('{}'), {});
  const back = parseJobs(JSON.stringify([job, null, { key: 'empty', songs: [] }, { songs: [1] }]));
  assert.deepEqual(Object.keys(back), ['playlist:p']);
});

const list = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `s${i + from}` }));
const plan = (items: { id: string }[], here: string[], whole?: number) => {
  const { pending, done, total } = planDownload(items, (s) => here.includes(s.id), whole);
  return { pending: pending.length, done, total };
};
const ids = (n: number) => list(n).map((s) => s.id);

test('the count runs over the whole list, not over what is missing', () => {
  assert.deepEqual(plan(list(120), ids(102)), { pending: 18, done: 102, total: 120 });
  assert.deepEqual(plan(list(120), []), { pending: 120, done: 0, total: 120 });
  assert.deepEqual(plan(list(5), ids(5)), { pending: 0, done: 5, total: 5 });
});

test('a song twice in the list counts once, here or not', () => {
  assert.deepEqual(plan([...list(4), ...list(4)], ids(1)), { pending: 3, done: 1, total: 4 });
});

test('what cannot be downloaded is not in the count', () => {
  const { pending, done, total } = planDownload(list(3), (s) => (s.id === 's1' ? null : false));
  assert.deepEqual([pending.length, done, total], [2, 0, 2]);
});

test('taken up again, it goes on from where it was in the whole list', () => {
  // 120 songs, 18 missing when it started; 10 of those came before it was cut.
  const first = planDownload(list(120), (s) => ids(102).includes(s.id));
  const cut = jobAfter(
    { key: 'favorites', songs: first.pending as never, albums: [], total: first.total },
    { ...end, cutShort: true },
  );
  assert.deepEqual(plan(cut!.songs, ids(112), cut!.total), { pending: 8, done: 112, total: 120 });
  // And trying again the two that failed.
  const failed = jobAfter(cut!, { ...end, failed: new Set(['s118', 's119']) });
  assert.deepEqual(plan(failed!.songs, ids(118), failed!.total), { pending: 2, done: 118, total: 120 });
  assert.equal(parseJobs(JSON.stringify([failed])).favorites.total, 120);
});
