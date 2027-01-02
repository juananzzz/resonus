/** Filing what a podcast's feed lists. Pure SQL, so it is tested on Node. */
import type { PodcastEpisode } from '@/api/subsonic';
import { episodePlayed } from '@/lib/episodeResume';

type Param = string | number | null;

interface Db {
  getAllAsync<T>(sql: string, params: Param[]): Promise<T[]>;
  runAsync(sql: string, params: Param[]): Promise<unknown>;
}

/** Five placeholders each, well under SQLite's limit. */
const EPISODES_PER_INSERT = 100;

/**
 * A channel's episodes, replaced by what its feed lists now. Many feeds list
 * only their latest ones, so an episode that was downloaded or hearted stays
 * after its feed drops it. One that comes back under another id takes its
 * download, its heart and where it was left along.
 *
 * Runs inside a transaction; returns the files no row names any more.
 */
export async function putEpisodes(db: Db, channelId: string, episodes: PodcastEpisode[]): Promise<string[]> {
  await db.runAsync(
    `DELETE FROM podcast_episodes WHERE channel_id = ?
       AND id NOT IN (SELECT episode_id FROM podcast_downloads)
       AND id NOT IN (SELECT id FROM podcast_favorites)`,
    [channelId],
  );
  const kept = await db.getAllAsync<{ id: string; url: string | null }>(
    'SELECT id, url FROM podcast_episodes WHERE channel_id = ?',
    [channelId],
  );
  // In batches: an old show lists thousands, and this runs on every refresh.
  for (let i = 0; i < episodes.length; i += EPISODES_PER_INSERT) {
    const part = episodes.slice(i, i + EPISODES_PER_INSERT);
    await db.runAsync(
      `INSERT OR REPLACE INTO podcast_episodes
         (id, channel_id, published_at, url, data)
       VALUES ${part.map(() => '(?, ?, ?, ?, ?)').join(',')}`,
      part.flatMap((e) => [e.id, e.channelId, e.publishedAt ?? null, e.url ?? null, JSON.stringify(e)]),
    );
  }
  const listed = new Set(episodes.map((e) => e.id));
  const byUrl = new Map(episodes.flatMap((e) => (e.url ? [[e.url, e.id] as const] : [])));
  for (const { id, url } of kept) {
    const now = url && !listed.has(id) ? byUrl.get(url) : undefined;
    if (!now) continue;
    await db.runAsync('UPDATE OR IGNORE podcast_downloads SET episode_id = ? WHERE episode_id = ?', [now, id]);
    await db.runAsync('UPDATE OR IGNORE podcast_progress SET episode_id = ? WHERE episode_id = ?', [now, id]);
    await db.runAsync('UPDATE OR IGNORE podcast_favorites SET id = ? WHERE id = ?', [now, id]);
    await db.runAsync('DELETE FROM podcast_episodes WHERE id = ?', [id]);
  }
  const orphan = `channel_id = ? AND episode_id NOT IN (SELECT id FROM podcast_episodes)`;
  const rows = await db.getAllAsync<{ file: string }>(`SELECT file FROM podcast_downloads WHERE ${orphan}`, [
    channelId,
  ]);
  await db.runAsync(`DELETE FROM podcast_downloads WHERE ${orphan}`, [channelId]);
  return rows.map((r) => r.file);
}

/** Ids per query, well under SQLite's limit. */
const IDS_PER_READ = 400;

/**
 * One show's cards for Home's "Next episode" (the rules are in
 * `listNextEpisodes`). Reads those rows alone: a show can list thousands,
 * notes included, and Home asks for every favorite at once.
 */
export async function nextEpisodes(
  db: Db,
  channelId: string,
  carryMax: number,
): Promise<{ head: PodcastEpisode[]; carry: PodcastEpisode[] }> {
  const progress = await db.getAllAsync<{ id: string; pos: number; dur: number; at: number }>(
    `SELECT episode_id AS id, position_sec AS pos, duration_sec AS dur, updated_at AS at
     FROM podcast_progress WHERE channel_id = ?`,
    [channelId],
  );
  const played = new Set(progress.filter((r) => episodePlayed(r.pos, r.dur)).map((r) => r.id));
  const newest = await db.getAllAsync<{ data: string }>(
    `SELECT data FROM podcast_episodes WHERE channel_id = ?
     ORDER BY COALESCE(published_at, 0) DESC, id ASC LIMIT 2`,
    [channelId],
  );
  const head = newest
    .map((r) => JSON.parse(r.data) as PodcastEpisode)
    .filter((e) => !!e.url && !played.has(e.id));
  const shown = new Set(head.map((e) => e.id));
  const started = progress
    .filter((r) => r.pos > 0 && !played.has(r.id) && !shown.has(r.id))
    .sort((a, b) => b.at - a.at)
    .map((r) => r.id);
  const carry: PodcastEpisode[] = [];
  for (let i = 0; i < started.length && carry.length < carryMax; i += IDS_PER_READ) {
    const ids = started.slice(i, i + IDS_PER_READ);
    const rows = await db.getAllAsync<{ id: string; data: string }>(
      `SELECT id, data FROM podcast_episodes
       WHERE channel_id = ? AND url <> '' AND id IN (${ids.map(() => '?').join(',')})`,
      [channelId, ...ids],
    );
    const byId = new Map(rows.map((r) => [r.id, r.data]));
    for (const id of ids) {
      const data = byId.get(id);
      if (data && carry.length < carryMax) carry.push(JSON.parse(data) as PodcastEpisode);
    }
  }
  return { head, carry };
}
