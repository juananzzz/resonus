/**
 * The year's Wrapped: a poster of the year's top artists, songs, minutes and
 * genre, drawn by make a wrapped (https://github.com/DevMatei/make-a-wrapped,
 * by DevMatei) through its public API.
 *
 * The numbers are worked out here, from the server, the way that site does it
 * for Navidrome: every song last played this year counts with all its plays.
 * Servers keep a count and a last date per song, not a log of every play, so
 * that is as close as any of them can get. Only the finished numbers and one
 * picture leave the phone; the server's address and password never do.
 */
import { File, Paths } from 'expo-file-system';

import { coverArtUrl, getArtistInfo, getRandomSongs, playedSongsPage } from '@/api/data';
import type { Song } from '@/api/subsonic';

const API = 'https://wrapped.devmatei.com/api/v1';
export const WRAPPED_REPO_URL = 'https://github.com/DevMatei/make-a-wrapped';
/** How many songs each request reads. */
const PAGE = 500;
/** A plain Subsonic server is read whole; past this it stops. */
const MAX_SONGS = 60_000;
/** What the API takes per list. */
const TOP = 5;

export interface WrappedStats {
  year: number;
  artists: { id?: string; name: string; plays: number }[];
  tracks: { title: string; artist?: string; plays: number }[];
  albums: { name: string; coverArt?: string; plays: number }[];
  minutes: number;
  genre?: string;
  /** Songs played this year, distinct. */
  songs: number;
}

/** The year the card is about: December's own, and in January the one just over. */
export function wrappedYear(now = new Date()): number | null {
  const m = now.getMonth();
  if (m === 11) return now.getFullYear();
  if (m === 0) return now.getFullYear() - 1;
  return null;
}

function playedAt(song: Song): number | null {
  if (!song.played) return null;
  const t = Date.parse(song.played);
  return Number.isFinite(t) ? t : null;
}

function bump<T extends { plays: number }>(
  map: Map<string, T>,
  key: string,
  plays: number,
  init: () => Omit<T, 'plays'>,
) {
  const cur = map.get(key);
  if (cur) cur.plays += plays;
  else map.set(key, { ...init(), plays } as T);
}

function top<T extends { plays: number }>(map: Map<string, T>, n = TOP): T[] {
  return [...map.values()].sort((a, b) => b.plays - a.plays).slice(0, n);
}

/** Reads the year's plays off the server. `onProgress` gets songs read so far. */
export async function collectWrapped(
  year: number,
  onProgress: (read: number) => void,
  signal?: AbortSignal,
): Promise<WrappedStats> {
  const from = new Date(year, 0, 1).getTime();
  const to = new Date(year + 1, 0, 1).getTime();
  const artists = new Map<string, { id?: string; name: string; plays: number }>();
  const tracks = new Map<string, { title: string; artist?: string; plays: number }>();
  const albums = new Map<string, { name: string; coverArt?: string; plays: number }>();
  const genres = new Map<string, { name: string; plays: number }>();
  let seconds = 0;
  let songs = 0;
  let read = 0;

  for (let offset = 0; offset < MAX_SONGS; offset += PAGE) {
    if (signal?.aborted) throw new Error('aborted');
    const { songs: page, ordered } = await playedSongsPage(PAGE, offset);
    read += page.length;
    onProgress(read);
    let past = false;
    for (const song of page) {
      const at = playedAt(song);
      if (at == null || at < from) {
        // Newest first: the first one from before the year ends it.
        if (ordered) {
          past = true;
          break;
        }
        continue;
      }
      if (at >= to) continue;
      const plays = song.playCount ?? 0;
      if (plays <= 0) continue;
      songs += 1;
      seconds += (song.duration ?? 0) * plays;
      const who = song.artists?.length
        ? song.artists
        : [{ id: song.artistId ?? '', name: song.artist ?? '' }];
      for (const a of who) {
        if (!a.name || a.name.toLowerCase() === 'various artists') continue;
        bump(artists, a.id || a.name, plays, () => ({
          id: a.id || undefined,
          name: a.name,
        }));
      }
      bump(tracks, song.id, plays, () => ({
        title: song.title,
        artist: song.artist,
      }));
      if (song.albumId && song.album) {
        bump(albums, song.albumId, plays, () => ({
          name: song.album ?? '',
          coverArt: song.coverArt || song.albumId,
        }));
      }
      const genre = song.genre?.trim();
      if (genre) bump(genres, genre.toLowerCase(), plays, () => ({ name: genre }));
    }
    if (past || page.length < PAGE) break;
  }

  return {
    year,
    artists: top(artists),
    tracks: top(tracks),
    albums: top(albums),
    minutes: Math.round(seconds / 60),
    genre: top(genres, 1)[0]?.name,
    songs,
  };
}

/**
 * TEMPORARY: a Wrapped made of random songs from the library, to show the
 * feature without showing anyone's own year. Remove before release.
 */
export async function sampleWrapped(year: number): Promise<WrappedStats> {
  const songs = await getRandomSongs(150);
  const artists = new Map<string, { id?: string; name: string; plays: number }>();
  const tracks: WrappedStats['tracks'] = [];
  const albums = new Map<string, { name: string; coverArt?: string; plays: number }>();
  const genres = new Map<string, { name: string; plays: number }>();
  for (const song of songs) {
    const name = song.artists?.[0]?.name ?? song.artist;
    if (name && name.toLowerCase() !== 'various artists' && !artists.has(name)) {
      artists.set(name, { id: song.artists?.[0]?.id ?? song.artistId, name, plays: 0 });
    }
    if (tracks.length < TOP) tracks.push({ title: song.title, artist: song.artist, plays: 0 });
    if (song.albumId && song.album && !albums.has(song.albumId)) {
      albums.set(song.albumId, {
        name: song.album,
        coverArt: song.coverArt || song.albumId,
        plays: 0,
      });
    }
    const genre = song.genre?.trim();
    if (genre) bump(genres, genre.toLowerCase(), 1, () => ({ name: genre }));
  }
  return {
    year,
    artists: [...artists.values()].slice(0, TOP),
    tracks,
    albums: [...albums.values()].slice(0, TOP),
    minutes: 8000 + Math.floor(Math.random() * 50_000),
    genre: top(genres, 1)[0]?.name,
    songs: songs.length,
  };
}

/** One of the poster designs the API offers. */
export interface WrappedTemplate {
  slug: string;
  name: string;
  preview: string;
}

/** The templates, most used first. */
export async function wrappedTemplates(): Promise<WrappedTemplate[]> {
  const res = await fetch(`${API}/templates?limit=30&sort=popular`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as {
    templates?: { slug: string; name: string; links?: { preview?: string } }[];
  };
  return (body.templates ?? []).map((t) => ({
    slug: t.slug,
    name: t.name,
    preview: `${t.links?.preview ?? `${API}/templates/${t.slug}/preview.png`}&size=sm`.replace(
      /^([^?]*)&/,
      '$1?',
    ),
  }));
}

/** What the API takes as artwork, by the file's first bytes; null for anything else. */
function imageType(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
  return null;
}

/** The picture for the poster's artwork slot: the top artist, else the top album. */
async function artwork(stats: WrappedStats): Promise<{ bytes: Uint8Array; type: string } | null> {
  const urls: string[] = [];
  const first = stats.artists[0];
  if (first?.id) {
    const info = await getArtistInfo(first.id).catch(() => null);
    if (info?.imageUrl) urls.push(info.imageUrl);
  }
  const cover = coverArtUrl(stats.albums[0]?.coverArt, 1000);
  if (cover) urls.push(cover);
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      const type = imageType(bytes);
      if (type) return { bytes, type };
    } catch {
      // The next one.
    }
  }
  return null;
}

const BOUNDARY = 'resonus-wrapped-boundary';

/**
 * The stats and the picture as one multipart body, by hand: the fetch Expo
 * installs takes no file by uri in a FormData, and bytes go up as they are.
 */
function multipart(payload: string, image: Uint8Array, type: string): Uint8Array {
  const enc = new TextEncoder();
  const head = enc.encode(
    `--${BOUNDARY}\r\nContent-Disposition: form-data; name="payload"\r\n\r\n${payload}\r\n` +
      `--${BOUNDARY}\r\nContent-Disposition: form-data; name="artwork"; filename="artwork"\r\n` +
      `Content-Type: ${type}\r\n\r\n`,
  );
  const tail = enc.encode(`\r\n--${BOUNDARY}--\r\n`);
  const out = new Uint8Array(head.length + image.length + tail.length);
  out.set(head, 0);
  out.set(image, head.length);
  out.set(tail, head.length + image.length);
  return out;
}

/** Thrown with the API's own message, which says what was wrong. */
export class WrappedError extends Error {}

/** Draws the poster and returns the PNG file's uri. */
export async function renderWrapped(stats: WrappedStats, template: string): Promise<string> {
  const payload = {
    template,
    data: {
      artists: stats.artists.map((a) => a.name.slice(0, 120)),
      tracks: stats.tracks.map((t) => t.title.slice(0, 120)),
      albums: stats.albums.map((a) => a.name.slice(0, 120)),
      minutes: stats.minutes.toLocaleString('en-US'),
      ...(stats.genre ? { genre: stats.genre.slice(0, 120) } : {}),
      period: { label: String(stats.year) },
    },
    format: 'png',
  };
  const art = await artwork(stats).catch(() => null);
  const headers = { 'X-Wrapped-Client': 'resonus' };
  const res = art
    ? await fetch(`${API}/wrapped`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': `multipart/form-data; boundary=${BOUNDARY}`,
        },
        body: multipart(JSON.stringify(payload), art.bytes, art.type).buffer as ArrayBuffer,
      })
    : await fetch(`${API}/wrapped`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new WrappedError(body?.error?.message ?? `HTTP ${res.status}`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  // A new name each time: the image view caches by address, and a poster
  // drawn again under the same name kept showing the one before.
  // The ones before for this template go; the other templates' stay, since
  // the screen goes back to them without drawing them again.
  const prefix = `resonus-wrapped-${stats.year}-${template}-`;
  for (const f of Paths.cache.list()) {
    if (f.name.startsWith(prefix)) f.delete();
  }
  const out = new File(Paths.cache, `${prefix}${Date.now()}.png`);
  out.create();
  out.write(bytes);
  return out.uri;
}
