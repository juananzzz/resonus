/**
 * Dispatch by server type. Exposes the same surface as `subsonic.ts`
 * but chooses the implementation based on the active profile: Jellyfin has its
 * own API (`jellyfin.ts`); Navidrome, OpenSubsonic, and Ampache speak Subsonic.
 *
 * Stores and screens that need to pass explicit `auth` import from
 * here (others use `data.ts`, which also handles offline mode).
 */
import { tg } from '@/i18n';
import * as Jellyfin from './jellyfin';
import * as Navidrome from './navidrome';
import * as Subsonic from './subsonic';
import { SubsonicRequestError } from './subsonic';
import {
  type AlbumListType,
  type SongListSort,
  type SortDirection,
  type StarType,
  type SubsonicAuth,
} from './subsonic';

export { COVER, normalizeUrl, SubsonicRequestError } from './subsonic';
export type {
  Album,
  AlbumListType,
  Artist,
  ArtistInfo,
  FolderContents,
  FolderEntry,
  Genre,
  GuestAlbum,
  LyricLine,
  MusicFolder,
  PlaybackState,
  Playlist,
  RadioStation,
  SavedQueue,
  ScanStatus,
  SearchResult,
  Song,
  SongListSort, SongLyrics, SortDirection, Starred, StarType, SubsonicAuth
} from './subsonic';

/** Implementation matching the profile (same signature in both). */
function api(auth: SubsonicAuth) {
  return auth.serverType === 'jellyfin' ? Jellyfin : Subsonic;
}

export function makeAuth(
  serverUrl: string,
  username: string,
  password: string,
  serverType?: string,
  plainAuth?: boolean,
  apiKey?: boolean,
  /** Jellyfin: sign in as this device again rather than as a new one. */
  deviceId?: string,
): Promise<SubsonicAuth> {
  if (apiKey) return Subsonic.makeApiKeyAuth(serverUrl, password, serverType);
  if (serverType === 'jellyfin') return Jellyfin.makeAuth(serverUrl, username, password, deviceId);
  return Subsonic.makeAuth(serverUrl, username, password, serverType, plainAuth);
}

export const ping = (auth: SubsonicAuth) => api(auth).ping(auth);

/**
 * Does the server at `serverUrl` respond with these credentials? Short probe
 * (to choose among several candidate URLs when switching networks). The internal
 * `ping` aborts after 15 s; here we cut earlier with a race against the
 * timeout to avoid waiting too long for an unreachable URL.
 */
export async function reachable(
  auth: SubsonicAuth,
  serverUrl: string,
  timeoutMs = 4000,
): Promise<boolean> {
  const candidate: SubsonicAuth = { ...auth, serverUrl };
  try {
    await Promise.race([
      ping(candidate),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), timeoutMs),
      ),
    ]);
    return true;
  } catch {
    return false;
  }
}

export const getMusicFolders = (auth: SubsonicAuth) => api(auth).getMusicFolders(auth);

// Folder navigation: Subsonic protocol only (Jellyfin doesn't use it; the UI
// hides the section for that backend), so it delegates directly to Subsonic.
export const getIndexes = (auth: SubsonicAuth, musicFolderId?: string) =>
  Subsonic.getIndexes(auth, musicFolderId);

export const getMusicDirectory = (auth: SubsonicAuth, id: string) =>
  Subsonic.getMusicDirectory(auth, id);

export const getAlbumList = (
  auth: SubsonicAuth,
  type?: AlbumListType,
  size?: number,
  offset?: number,
  musicFolderId?: string,
) => api(auth).getAlbumList(auth, type, size, offset, musicFolderId);

export const getGenres = (auth: SubsonicAuth) => api(auth).getGenres(auth);

export const getAlbumsByGenre = (
  auth: SubsonicAuth,
  genre: string,
  size?: number,
  offset?: number,
  musicFolderId?: string,
  // Jellyfin's alone, like the songs below: `getAlbumList2` takes one of its
  // own fixed types OR a genre, never both.
  sort?: AlbumListType,
  dir?: SortDirection,
) => api(auth).getAlbumsByGenre(auth, genre, size, offset, musicFolderId, sort, dir);

export const getSongList = (
  auth: SubsonicAuth,
  sort?: SongListSort,
  count?: number,
  offset?: number,
  musicFolderId?: string,
) => api(auth).getSongList(auth, sort, count, offset, musicFolderId);

export const searchSongs = (
  auth: SubsonicAuth,
  query: string,
  count?: number,
  musicFolderId?: string,
) => api(auth).searchSongs(auth, query, count, musicFolderId);

export const getSongsByGenre = (
  auth: SubsonicAuth,
  genre: string,
  count?: number,
  offset?: number,
  musicFolderId?: string,
  // Only Jellyfin reads it: `getSongsByGenre` is a Subsonic endpoint that takes
  // no order, which is the whole reason the genre screen asks the data layer
  // what each server can do before it offers a menu (see `genreSongSorts`).
  sort?: SongListSort,
  dir?: SortDirection,
) => api(auth).getSongsByGenre(auth, genre, count, offset, musicFolderId, sort, dir);

export const getAlbum = (auth: SubsonicAuth, id: string) => api(auth).getAlbum(auth, id);

export const getArtists = (auth: SubsonicAuth, musicFolderId?: string) =>
  api(auth).getArtists(auth, musicFolderId);

export const getArtist = (auth: SubsonicAuth, id: string) => api(auth).getArtist(auth, id);

export const getArtistInfo = (auth: SubsonicAuth, id: string) => api(auth).getArtistInfo(auth, id);

export const getPublicAlbumArt = (auth: SubsonicAuth, id: string) =>
  api(auth).getPublicAlbumArt(auth, id);

export const getAppearsOn = (
  auth: SubsonicAuth,
  artistId: string,
  artistName: string,
  musicFolderId?: string,
) => api(auth).getAppearsOn(auth, artistId, artistName, musicFolderId);

export const getTopSongs = (
  auth: SubsonicAuth,
  artist: string,
  count?: number,
  artistId?: string,
) => api(auth).getTopSongs(auth, artist, count, artistId);

export const getSimilarSongs = (auth: SubsonicAuth, id: string, count?: number) =>
  api(auth).getSimilarSongs(auth, id, count);

export const getMostPlayedSongs = (auth: SubsonicAuth, size?: number, musicFolderId?: string) =>
  api(auth).getMostPlayedSongs(auth, size, musicFolderId);

export const getRandomSongs = (
  auth: SubsonicAuth,
  size?: number,
  genre?: string,
  musicFolderId?: string,
) => api(auth).getRandomSongs(auth, size, genre, musicFolderId);

export const search = (auth: SubsonicAuth, query: string, musicFolderId?: string) =>
  api(auth).search(auth, query, musicFolderId);

export const searchAlbums = (
  auth: SubsonicAuth,
  query: string,
  count?: number,
  musicFolderId?: string,
) => api(auth).searchAlbums(auth, query, count, musicFolderId);

export const getStarred = (auth: SubsonicAuth, musicFolderId?: string) =>
  api(auth).getStarred(auth, musicFolderId);

export const star = (auth: SubsonicAuth, id: string, type?: StarType) =>
  api(auth).star(auth, id, type);

export const unstar = (auth: SubsonicAuth, id: string, type?: StarType) =>
  api(auth).unstar(auth, id, type);

export const setRating = (auth: SubsonicAuth, id: string, rating: number) =>
  api(auth).setRating(auth, id, rating);

export const getPlaylists = (auth: SubsonicAuth) => api(auth).getPlaylists(auth);

export const getPlaylist = (auth: SubsonicAuth, id: string) => api(auth).getPlaylist(auth, id);

export const addToPlaylist = (auth: SubsonicAuth, playlistId: string, songIds: string[]) =>
  api(auth).addToPlaylist(auth, playlistId, songIds);

export const createPlaylist = (auth: SubsonicAuth, name: string) =>
  api(auth).createPlaylist(auth, name);

export const deletePlaylist = (auth: SubsonicAuth, id: string) =>
  api(auth).deletePlaylist(auth, id);

export const updatePlaylist = (
  auth: SubsonicAuth,
  id: string,
  changes: { name?: string; comment?: string; public?: boolean },
) => api(auth).updatePlaylist(auth, id, changes);

export const removeFromPlaylist = (auth: SubsonicAuth, id: string, index: number) =>
  api(auth).removeFromPlaylist(auth, id, index);

export const reorderPlaylist = (auth: SubsonicAuth, id: string, songIds: string[]) =>
  api(auth).reorderPlaylist(auth, id, songIds);

export const getScanStatus = (auth: SubsonicAuth) => api(auth).getScanStatus(auth);

export const startScan = (auth: SubsonicAuth) => api(auth).startScan(auth);

export const getLyrics = (auth: SubsonicAuth, artist: string, title: string) =>
  api(auth).getLyrics(auth, artist, title);

export const getLyricsBySongId = (auth: SubsonicAuth, id: string) =>
  api(auth).getLyricsBySongId(auth, id);

export const savePlayQueue = (
  auth: SubsonicAuth,
  ids: string[],
  currentId: string,
  positionMs: number,
) => api(auth).savePlayQueue(auth, ids, currentId, positionMs);

export const getPlayQueue = (auth: SubsonicAuth) => api(auth).getPlayQueue(auth);

/** Subsonic only: Jellyfin keeps its sessions behind an API of its own. */
export const getNowPlaying = async (auth: SubsonicAuth): Promise<Subsonic.NowPlayingEntry[]> =>
  auth.serverType === 'jellyfin' ? [] : Subsonic.getNowPlaying(auth);

export const scrobble = (auth: SubsonicAuth, id: string, submission?: boolean) =>
  api(auth).scrobble(auth, id, submission);

export const submitPlay = (auth: SubsonicAuth, id: string, at: number) =>
  api(auth).submitPlay(auth, id, at);

/**
 * Does the server take playback state (paused, stopped), or only "now playing"?
 * Jellyfin reports session state too (`/Sessions/Playing*`), but the client
 * intentionally keeps stop out of it so played counts stay on threshold scrobbles.
 */
export const supportsPlaybackReport = async (auth: SubsonicAuth): Promise<boolean> =>
  auth.serverType === 'jellyfin' ||
  (await Subsonic.getOpenSubsonicExtensions(auth)).includes('playbackReport');

export const reportPlayback = (
  auth: SubsonicAuth,
  id: string,
  state: Subsonic.PlaybackState,
  positionSec: number,
) =>
  auth.serverType === 'jellyfin'
    ? Jellyfin.reportPlayback(auth, id, state, positionSec)
    : Subsonic.reportPlayback(auth, id, state, positionSec);

export const getRadioStations = (auth: SubsonicAuth) => api(auth).getRadioStations(auth);

/**
 * A station's stream, at the moment of playing it: its own address where it
 * has one (every Subsonic station, most Jellyfin ones), else whatever
 * Jellyfin opens for that channel.
 */
export const radioStreamUrl = async (
  auth: SubsonicAuth,
  station: Subsonic.RadioStation,
): Promise<string | null> =>
  station.streamUrl ||
  (auth.serverType === 'jellyfin' ? Jellyfin.resolveRadioStream(auth, station.id) : null);

export const createRadioStation = (
  auth: SubsonicAuth,
  name: string,
  streamUrl: string,
  homePageUrl?: string,
) => api(auth).createRadioStation(auth, name, streamUrl, homePageUrl);

export const updateRadioStation = (
  auth: SubsonicAuth,
  id: string,
  name: string,
  streamUrl: string,
  homePageUrl?: string,
) => api(auth).updateRadioStation(auth, id, name, streamUrl, homePageUrl);

export const deleteRadioStation = (auth: SubsonicAuth, id: string) =>
  api(auth).deleteRadioStation(auth, id);

export const coverArtUrl = (auth: SubsonicAuth, id: string | undefined, size?: number) =>
  api(auth).coverArtUrl(auth, id, size);

export const downloadUrl = (auth: SubsonicAuth, id: string) => api(auth).downloadUrl(auth, id);

export const streamUrl = (
  auth: SubsonicAuth,
  id: string,
  maxBitRate?: number,
  timeOffset?: number,
  format?: string,
) => api(auth).streamUrl(auth, id, maxBitRate, timeOffset, format);

/** Server OpenSubsonic extensions (Jellyfin doesn't have them: empty list). */
export const getOpenSubsonicExtensions = (auth: SubsonicAuth): Promise<string[]> =>
  auth.serverType === 'jellyfin'
    ? Promise.resolve([])
    : Subsonic.getOpenSubsonicExtensions(auth);

/**
 * Can the server start a stream partway into the track? That is what moving
 * around inside a transcode comes down to, since the stream is being made as it
 * is sent. Subsonic servers announce it as an OpenSubsonic extension and most
 * don't have it; Jellyfin's streaming endpoint takes the offset itself, so
 * there is nothing to ask it.
 */
export const supportsTranscodeOffset = async (auth: SubsonicAuth): Promise<boolean> =>
  auth.serverType === 'jellyfin' ||
  (await Subsonic.getOpenSubsonicExtensions(auth)).includes('transcodeOffset');

/**
 * Gives the signed-in user a new password on the server itself (#380). Only
 * their own: no server lets one user change another's this way, and an admin
 * changing someone else's does it in the server's own pages.
 *
 * The current password is asked for and checked whatever the server: Navidrome
 * and Jellyfin check it themselves, and Subsonic's `changePassword` does not,
 * so it is compared with what the profile holds. The errors carry words fit to
 * show; nothing on this phone changes here (`useAuthStore.changePassword`
 * saves the new one once this succeeds).
 */
export async function changeServerPassword(auth: SubsonicAuth, current: string, next: string): Promise<void> {
  if (auth.serverType === 'jellyfin') return Jellyfin.changePassword(auth, current, next);
  if (auth.serverType === 'navidrome') {
    // Navidrome's Subsonic API answers 501 to `changePassword`: its own API is
    // the way, and it asks for the current password itself.
    try {
      await Navidrome.updateOwnAccount(auth, current, { password: next });
    } catch (e) {
      throw accountError(e);
    }
    return;
  }
  if ((await Subsonic.matchesSaved(auth, current)) === false) {
    throw new SubsonicRequestError(tg('The current password is not right'), false);
  }
  await Subsonic.changePassword(auth, next);
}

/** A Navidrome account error, in words a person can act on. */
export function accountError(e: unknown): Error {
  const kind = (e as { kind?: string } | null)?.kind;
  if (kind === 'auth') return new Error(tg('The current password is not right'));
  if (kind === 'forbidden') return new Error(tg("Your server doesn't let accounts be changed from apps"));
  return e instanceof Error ? e : new Error(String(e));
}
