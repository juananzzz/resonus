/** A feed read over what the device already has, on a real SQLite. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import type { PodcastEpisode } from '@/api/subsonic';
import { putEpisodes } from '@/lib/podcastEpisodes';

const ep = (id: string, url = `https://x/${id}.mp3`) =>
  ({ id, channelId: 'c', title: id, url }) as unknown as PodcastEpisode;

function open() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE podcast_episodes (id TEXT PRIMARY KEY, channel_id TEXT, published_at INTEGER, url TEXT, data TEXT);
    CREATE TABLE podcast_favorites (id TEXT PRIMARY KEY, kind TEXT, channel_id TEXT, favorited_at INTEGER);
    CREATE TABLE podcast_progress (episode_id TEXT PRIMARY KEY);
    CREATE TABLE podcast_downloads (episode_id TEXT PRIMARY KEY, channel_id TEXT, file TEXT);`);
  const run = (sql: string, ...p: (string | number | null)[]) => db.prepare(sql).run(...p);
  return {
    ids: (table: string, col = 'id') =>
      db.prepare(`SELECT ${col} AS v FROM ${table} ORDER BY v`).all().map((r) => r.v),
    download: (id: string) => run('INSERT INTO podcast_downloads VALUES (?, ?, ?)', id, 'c', `${id}.file`),
    heart: (id: string) => run("INSERT INTO podcast_favorites VALUES (?, 'episode', 'c', 1)", id),
    getAllAsync: async <T>(sql: string, p: (string | number | null)[]) => db.prepare(sql).all(...p) as T[],
    runAsync: async (sql: string, p: (string | number | null)[]) => run(sql, ...p),
  };
}

test('an episode that leaves the feed stays if it was downloaded or hearted', async () => {
  const db = open();
  await putEpisodes(db, 'c', [ep('1'), ep('2'), ep('3')]);
  db.download('1');
  db.heart('2');
  assert.deepEqual(await putEpisodes(db, 'c', [ep('4')]), []);
  assert.deepEqual(db.ids('podcast_episodes'), ['1', '2', '4']);
  assert.deepEqual(db.ids('podcast_downloads', 'episode_id'), ['1']);
});

test('one listed again under another id takes its download and heart along', async () => {
  const db = open();
  await putEpisodes(db, 'c', [ep('old', 'https://x/a.mp3')]);
  db.download('old');
  db.heart('old');
  assert.deepEqual(await putEpisodes(db, 'c', [ep('new', 'https://x/a.mp3')]), []);
  assert.deepEqual(db.ids('podcast_episodes'), ['new']);
  assert.deepEqual(db.ids('podcast_downloads', 'episode_id'), ['new']);
  assert.deepEqual(db.ids('podcast_favorites'), ['new']);
});

test('a download of an episode nobody has any more gives its file back', async () => {
  const db = open();
  db.download('gone');
  assert.deepEqual(await putEpisodes(db, 'c', [ep('1')]), ['gone.file']);
  assert.deepEqual(db.ids('podcast_downloads', 'episode_id'), []);
});
