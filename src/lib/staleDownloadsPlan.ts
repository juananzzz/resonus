/**
 * Downloads the server no longer knows, matched to what it calls them now.
 *
 * Navidrome builds an album's and a song's id from the library they sit in, so
 * a library that is removed and added again (or a whole server rebuilt) gives
 * every song and album a new id. The artist keeps theirs: it is made from the
 * name alone. The phone is left holding files under ids that mean nothing any
 * more. Online the album then reads as not downloaded; downloading it again
 * makes a second copy under the new ids, and offline both show, the same album
 * twice under the same artist.
 *
 * This is the pure half, checkable on a laptop: given one old album as the
 * catalog has it and what the server answers for its name, say which old songs
 * are exact copies of something already downloaded again, and whether the rest
 * can simply be renamed to their new ids, file kept. Anything short of a
 * certain match is left alone: a download that stays stale costs a duplicate,
 * one deleted by mistake costs music that may not be downloadable again.
 */
import type { Album, Song } from '@/api/subsonic';

/** `normKey` from `localLibrary`, which cannot be imported where this is tested. */
function normKey(s: string): string {
  return s.toLowerCase().trim().replace(/\s+/g, ' ');
}

export interface StalePlan {
  /** Old song ids whose new copy is already downloaded: safe to delete. */
  duplicates: string[];
  /** Old id to new id, for songs and their album, when the whole album matched. */
  remap: Map<string, string> | null;
}

const NONE: StalePlan = { duplicates: [], remap: null };

/** The album artist ids an old song was filed under, as far as it says. */
function artistIdsOf(songs: Song[]): Set<string> {
  const ids = new Set<string>();
  for (const s of songs) {
    for (const a of s.albumArtists ?? []) if (a.id) ids.add(a.id);
    if (!s.albumArtists?.length && s.artistId) ids.add(s.artistId);
  }
  return ids;
}

/**
 * The one album on the server that is this old one under a new id, or null.
 *
 * Same name and same album artist. The artist is compared by id, which
 * survives the change that broke the album's, and only by name when the old
 * songs carry no id to compare. More than one candidate is not guessed
 * between: two libraries can hold the same record.
 */
export function pickAlbum(oldAlbumId: string, oldSongs: Song[], found: Album[]): Album | null {
  const name = oldSongs[0]?.album;
  if (!name) return null;
  const ids = artistIdsOf(oldSongs);
  const artistName = normKey(oldSongs[0]?.albumArtists?.[0]?.name ?? oldSongs[0]?.artist ?? '');
  const same = found.filter((a) => {
    if (a.id === oldAlbumId || normKey(a.name ?? '') !== normKey(name)) return false;
    if (ids.size > 0 && a.artistId) return ids.has(a.artistId);
    return !!artistName && normKey(a.artist ?? '') === artistName;
  });
  return same.length === 1 ? same[0] : null;
}

function songKey(s: Song): string {
  return `${s.discNumber ?? 1}|${s.track ?? 0}|${normKey(s.title ?? '')}`;
}

/**
 * Each old song's new id, where exactly one new song has its disc, track and
 * title, and a length within two seconds when both say one.
 */
export function matchSongs(oldSongs: Song[], newSongs: Song[]): Map<string, string> {
  const byKey = new Map<string, Song | null>();
  for (const s of newSongs) {
    const k = songKey(s);
    // Two new songs with one key: neither can be told from the other.
    byKey.set(k, byKey.has(k) ? null : s);
  }
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const old of oldSongs) {
    const hit = byKey.get(songKey(old));
    if (!hit || hit.id === old.id || used.has(hit.id)) continue;
    if (old.duration && hit.duration && Math.abs(old.duration - hit.duration) > 2) continue;
    used.add(hit.id);
    out.set(old.id, hit.id);
  }
  return out;
}

/**
 * What to do about one old album.
 *
 * `downloaded` is every song id with a file on the phone, `catalogAlbums`
 * every album id in the download catalog. A rename is only offered when it can
 * not land on anything already there: every old song matched, none of their
 * new ids downloaded, the new album not in the catalog. Otherwise the copies
 * that already exist again are the only thing touched.
 */
export function planAlbum(
  oldAlbumId: string,
  oldSongs: Song[],
  newAlbum: Album | null,
  newSongs: Song[],
  downloaded: Set<string>,
  catalogAlbums: Set<string>,
): StalePlan {
  if (!newAlbum || oldSongs.length === 0) return NONE;
  const matched = matchSongs(oldSongs, newSongs);
  const duplicates = oldSongs
    .filter((s) => {
      const to = matched.get(s.id);
      return !!to && downloaded.has(to);
    })
    .map((s) => s.id);
  const whole =
    duplicates.length === 0 &&
    matched.size === oldSongs.length &&
    !catalogAlbums.has(newAlbum.id);
  if (!whole) return { duplicates, remap: null };
  const remap = new Map(matched);
  remap.set(oldAlbumId, newAlbum.id);
  return { duplicates, remap };
}
