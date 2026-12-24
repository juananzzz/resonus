import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type DownloadJob, jobAfter, parseJobs } from '../src/lib/downloadJobs';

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
