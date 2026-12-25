/**
 * Finds the downloads a Navidrome server no longer knows and puts them right.
 * The matching itself is in `staleDownloadsPlan.ts`; this is where it meets
 * the server and the catalog.
 *
 * Careful by construction, because the far end of it deletes files:
 *
 * - **Only on an answer.** Every batch of ids has to come back, or the run
 *   stops and concludes nothing. A song is stale only when the server was asked
 *   about it and left it out, never because a request failed.
 * - **Only with something found.** A run in which not one downloaded id is
 *   known to the server is a wrong profile or a server that is not answering
 *   the question asked, not a library where everything moved, and it stops.
 * - **Only exact copies are deleted.** The old file goes only when the song it
 *   matched is downloaded again under its new id, which is the duplicate the
 *   person is looking at. Everything else is renamed, file kept, or left.
 *
 * At most once a week per profile, in the background, after the start.
 */
import * as Nd from '@/api/navidrome';
import { getAlbum, searchAlbums, type Song, type SubsonicAuth } from '@/api/subsonic';
import { allAlbums, allSongs, remapCatalogIds } from '@/lib/downloadsDb';
import { hashKey } from '@/lib/localLibrary';
import { remapMirrorIds } from '@/lib/mirrorDb';
import { primaryUrl } from '@/lib/serverUrls';
import { pickAlbum, planAlbum } from '@/lib/staleDownloadsPlan';
import { getItem, setItem } from '@/lib/storage';
import { useAuthStore } from '@/store/auth';
import { useAutoDownloads } from '@/store/autoDownloads';
import { serverDir, useDownloads } from '@/store/downloads';
import { pathsFor as mirrorPathsFor } from '@/store/libraryMirror';
import { useOfflineQueue } from '@/store/offlineQueue';
import { usePins } from '@/store/pins';
import { usePlaylistFolders } from '@/store/playlistFolders';
import { remapQueueIds } from '@/store/player';

const WEEK = 7 * 24 * 60 * 60 * 1000;
/** Ids per question: a URL of about five kilobytes. */
const BATCH = 200;
/** Old albums looked up per run. A run that reaches it does not mark itself
 *  done, so the next start carries on where it stopped. */
const MAX_ALBUMS = 300;

let outcome = 'not checked this session';

/** One line for the Diagnostics report. */
export function staleStatus(): string {
  return outcome;
}

function stampKey(auth: SubsonicAuth): string {
  return `resonus.staleCheck.${hashKey(`${primaryUrl(auth)}|${auth.username}`)}`;
}

const running = new Set<string>();

/** Still this profile on screen? The auth object itself is replaced by an
 *  equal one during the start, so it is compared by what it names. */
function stillActive(auth: SubsonicAuth): boolean {
  const now = useAuthStore.getState().auth;
  return !!now && now.username === auth.username && primaryUrl(now) === primaryUrl(auth);
}

/** Which of these ids the server still has. Throws rather than guess. */
async function known(auth: SubsonicAuth, ids: string[]): Promise<Set<string>> {
  const asked = new Set(ids);
  const found = await Nd.songIdsInLibraries(auth, ids, []);
  // An answer about songs nobody asked about is a filter the server ignored,
  // and "everything I asked about is missing" would follow from it.
  for (const id of found) if (!asked.has(id)) throw new Error('unexpected ids');
  return found;
}

export async function fixStaleDownloads(auth: SubsonicAuth): Promise<void> {
  if (auth.serverType !== 'navidrome' || !(auth.ndPassword ?? auth.password)) return;
  const key = stampKey(auth);
  if (running.has(key)) return;
  const last = Number(await getItem(key).catch(() => null)) || 0;
  if (Date.now() - last < WEEK) {
    outcome = `last checked ${new Date(last).toISOString().slice(0, 10)}`;
    return;
  }
  running.add(key);
  try {
    // After the repair for Navidrome's own change of id format, never beside
    // it: both rewrite the catalog. Shared if it is already running.
    await import('@/lib/navidromeRepair')
      .then((m) => m.repairIfMigrated(auth))
      .catch(() => {});
    await run(auth, key);
  } catch (e) {
    outcome = `stopped: ${e instanceof Error ? e.message : 'unknown'}`;
  } finally {
    running.delete(key);
  }
}

async function run(auth: SubsonicAuth, key: string): Promise<void> {
  const dir = serverDir(auth);
  const songs = await allSongs(dir);
  const withFile = songs.filter((s) => !!s.localUri);
  if (withFile.length === 0) {
    outcome = 'nothing downloaded';
    await setItem(key, String(Date.now())).catch(() => {});
    return;
  }

  const stillThere = new Set<string>();
  for (let i = 0; i < withFile.length; i += BATCH) {
    const part = withFile.slice(i, i + BATCH).map((s) => s.id);
    for (const id of await known(auth, part)) stillThere.add(id);
    // Signed out or offline halfway: what was learnt is about a profile that
    // may no longer be the one on screen.
    if (useAuthStore.getState().offline || !stillActive(auth)) {
      outcome = 'stopped: profile changed';
      return;
    }
  }
  if (stillThere.size === 0) {
    outcome = `stopped: none of ${withFile.length} known to the server`;
    return;
  }

  const stale = withFile.filter((s) => !stillThere.has(s.id));
  if (stale.length === 0) {
    outcome = `all ${withFile.length} known`;
    await setItem(key, String(Date.now())).catch(() => {});
    return;
  }

  const byAlbum = new Map<string, Song[]>();
  for (const s of stale) {
    if (!s.albumId) continue;
    const list = byAlbum.get(s.albumId) ?? [];
    list.push(s);
    byAlbum.set(s.albumId, list);
  }

  const downloaded = new Set(withFile.map((s) => s.id));
  const inCatalog = new Set(songs.map((s) => s.id));
  const catalogAlbums = new Set((await allAlbums(dir)).map((a) => a.id));
  // The old album's songs in the catalog, all of them: an album is only
  // renamed whole.
  const songsOf = new Map<string, Song[]>();
  for (const s of songs) {
    if (!s.albumId || !byAlbum.has(s.albumId)) continue;
    const list = songsOf.get(s.albumId) ?? [];
    list.push(s);
    songsOf.set(s.albumId, list);
  }
  const duplicates: string[] = [];
  const remap = new Map<string, string>();
  let renamed = 0;
  let looked = 0;
  for (const [oldAlbumId, oldSongs] of byAlbum) {
    if (looked >= MAX_ALBUMS) break;
    looked++;
    const all = songsOf.get(oldAlbumId) ?? oldSongs;
    let plan;
    try {
      const found = await searchAlbums(auth, oldSongs[0].album ?? '', 20);
      const album = pickAlbum(oldAlbumId, all, found);
      const fresh = album ? (await getAlbum(auth, album.id)).songs : [];
      plan = planAlbum(oldAlbumId, all, album, fresh, downloaded, catalogAlbums);
    } catch {
      continue;
    }
    duplicates.push(...plan.duplicates);
    // A row with no file can still hold the new id, and two rows onto one id
    // is the one thing the catalog's rename refuses outright.
    if (plan.remap && ![...plan.remap].some(([from, to]) => from !== oldAlbumId && inCatalog.has(to))) {
      for (const [from, to] of plan.remap) remap.set(from, to);
      renamed += plan.remap.size - 1;
    }
  }
  if (!stillActive(auth)) {
    outcome = 'stopped: profile changed';
    return;
  }

  if (duplicates.length > 0) await useDownloads.getState().deleteSongs(duplicates);

  if (remap.size > 0) {
    const f = (id: string) => remap.get(id) ?? id;
    await remapCatalogIds(dir, f);
    const mirror = mirrorPathsFor(auth);
    await remapMirrorIds(mirror.dir, mirror.profile, f).catch(() => {});
    useOfflineQueue.getState().remapIds(f);
    remapQueueIds(f);
    usePins.getState().remapIds(f);
    usePlaylistFolders.getState().remapIds(f);
    useAutoDownloads.getState().remapIds(f);
    await useDownloads.getState().hydrate();
  }

  outcome =
    `${stale.length} of ${withFile.length} unknown to the server, ` +
    `${duplicates.length} duplicates removed, ${renamed} renamed` +
    (looked < byAlbum.size ? ` (${looked} of ${byAlbum.size} albums, more next start)` : '');
  if (looked >= byAlbum.size) await setItem(key, String(Date.now())).catch(() => {});
}
