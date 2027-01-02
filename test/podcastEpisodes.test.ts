/** A feed read over what the device already has, on a real SQLite. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import type { PodcastEpisode } from '@/api/subsonic';
import { nextEpisodes, putEpisodes } from '@/lib/podcastEpisodes';

const ep = (id: string, url = `https://x/${id}.mp3`) =>
  ({ id, channelId: 'c', title: id, url }) as unknown as PodcastEpisode;

function open() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE podcast_episodes (id TEXT PRIMARY KEY, channel_id TEXT, published_at INTEGER, url TEXT, data TEXT);
    CREATE TABLE podcast_favorites (id TEXT PRIMARY KEY, kind TEXT, channel_id TEXT, favorited_at INTEGER);
    CREATE TABLE podcast_progress (episode_id TEXT PRIMARY KEY, channel_id TEXT, position_sec REAL, duration_sec REAL, updated_at INTEGER);
    CREATE TABLE podcast_downloads (episode_id TEXT PRIMARY KEY, channel_id TEXT, file TEXT);`);
  const run = (sql: string, ...p: (string | number | null)[]) => db.prepare(sql).run(...p);
  return {
    ids: (table: string, col = 'id') =>
      db.prepare(`SELECT ${col} AS v FROM ${table} ORDER BY v`).all().map((r) => r.v),
    download: (id: string) => run('INSERT INTO podcast_downloads VALUES (?, ?, ?)', id, 'c', `${id}.file`),
    heart: (id: string) => run("INSERT INTO podcast_favorites VALUES (?, 'episode', 'c', 1)", id),
    left: (id: string, sec: number, at: number) =>
      run('INSERT INTO podcast_progress VALUES (?, ?, ?, 1000, ?)', id, 'c', sec, at),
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

test('the next episodes are the two newest unplayed, then the ones left halfway', async () => {
  const db = open();
  const at = (id: string, publishedAt: number, url?: string) => ({ ...ep(id, url), publishedAt });
  await putEpisodes(db, 'c', [at('5', 5), at('4', 4), at('3', 3), at('2', 2), at('1', 1), at('0', 0, '')]);
  db.left('5', 1000, 9); // played
  db.left('4', 300, 1); // one of the two newest: not repeated
  db.left('3', 300, 2);
  db.left('2', 0, 8); // never started
  db.left('1', 300, 3);
  db.left('0', 300, 7); // nothing to play
  db.left('gone', 300, 6);
  const ids = async (max: number) => {
    const { head, carry } = await nextEpisodes(db, 'c', max);
    return [head.map((e) => e.id), carry.map((e) => e.id)];
  };
  assert.deepEqual(await ids(8), [['4'], ['1', '3']]);
  assert.deepEqual(await ids(1), [['4'], ['1']]);
});
