/** The app's folder moving on iOS, over a real SQLite. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { movedColumns, movedText } from '@/lib/movedHome';

const homeOf = (n: number) =>
  `file:///var/mobile/Containers/Data/Application/0000000${n}-AAAA-BBBB-CCCC-DDDDDDDDDDDD/Documents/`;
const [first, second, now] = [homeOf(1), homeOf(2), homeOf(3)];
const FILES_APP = 'file:///private/var/mobile/Containers/Shared/AppGroup/0-1/File%20Provider%20Storage/a.mp3';

function open() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE songs (id TEXT, local_uri TEXT, data TEXT NOT NULL)');
  return {
    db,
    getFirstAsync: async <T>(sql: string, p: string[]) => (db.prepare(sql).get(...p) as T) ?? null,
    runAsync: async (sql: string, p: string[]) => db.prepare(sql).run(...p),
  };
}

test('text saved before an update points at the folder of now', () => {
  const saved = JSON.stringify({ a: `${first}avatars/1.jpg`, b: FILES_APP, c: `${now}x`, d: 'https://x/Documents/y' });
  assert.deepEqual(JSON.parse(movedText(saved, now)), {
    a: `${now}avatars/1.jpg`,
    b: FILES_APP,
    c: `${now}x`,
    d: 'https://x/Documents/y',
  });
});

test('every download is found again, whichever update it is from', async () => {
  const s = open();
  const put = s.db.prepare('INSERT INTO songs VALUES (?, ?, ?)');
  put.run('1', `${first}downloads/h/files/a.mp3`, `{"localUri":"${first}downloads/h/files/a.mp3"}`);
  put.run('2', `${second}downloads/h/files/b.mp3`, `{"cover":"${first}c.jpg","other":"${now}d.jpg"}`);
  put.run('3', `${now}downloads/h/files/c.mp3`, '{}');
  put.run('4', null, `{"localUri":"${FILES_APP}"}`);
  await movedColumns(s, [['songs', 'local_uri'], ['songs', 'data']], now);
  const rows = s.db.prepare('SELECT * FROM songs ORDER BY id').all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [
    { id: '1', local_uri: `${now}downloads/h/files/a.mp3`, data: `{"localUri":"${now}downloads/h/files/a.mp3"}` },
    { id: '2', local_uri: `${now}downloads/h/files/b.mp3`, data: `{"cover":"${now}c.jpg","other":"${now}d.jpg"}` },
    { id: '3', local_uri: `${now}downloads/h/files/c.mp3`, data: '{}' },
    { id: '4', local_uri: null, data: `{"localUri":"${FILES_APP}"}` },
  ]);
});
