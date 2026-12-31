/** Filing what a podcast's feed lists. Pure SQL, so it is tested on Node. */
import type { PodcastEpisode } from '@/api/subsonic';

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
