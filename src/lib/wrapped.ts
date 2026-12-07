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

import {
  coverArtUrl,
  getAlbumList,
  getArtistInfo,
  getRandomSongs,
  getStarred,
  playedSongsPage,
} from '@/api/data';
import type { Song } from '@/api/subsonic';

const API = 'https://wrapped.devmatei.com/api/v1';
export const WRAPPED_REPO_URL = 'https://github.com/DevMatei/make-a-wrapped';
/** How many songs each request reads. */
const PAGE = 500;
/** A plain Subsonic server is read whole; past this it stops. */
const MAX_SONGS = 60_000;
/** What the poster takes per list. */
const TOP = 5;
/** Formats that keep every bit of the original. */
const LOSSLESS = new Set(['flac', 'alac', 'wav', 'aiff', 'aif', 'ape', 'wv', 'dsf', 'dff']);

/** A song played this year, with what the stories need to know about it. */
export interface WrappedTrack {
  id: string;
  title: string;
  artist?: string;
  artistIds: string[];
  album?: string;
  albumId?: string;
  coverArt?: string;
  duration: number;
  plays: number;
  genre?: string;
  year?: number;
  suffix?: string;
  bitDepth?: number;
  samplingRate?: number;
}

export interface WrappedStats {
  year: number;
  minutes: number;
  /** Songs played this year, distinct. */
  songs: number;
  artistCount: number;
  genreCount: number;
  plays: number;
  artists: { id?: string; name: string; plays: number; image?: string }[];
  tracks: WrappedTrack[];
  albums: {
    id: string;
    name: string;
    artist?: string;
    coverArt?: string;
    plays: number;
    tracksPlayed: number;
  }[];
  genre?: string;
  genres: string[];
  /** Plays by decade (1990 for the nineties), oldest first. */
  decades: { decade: number; plays: number }[];
  /** The average release year, weighted by plays. */
  avgYear?: number;
  /** Share of plays in a lossless format, 0 to 1; undefined when no format is known. */
  lossless?: number;
  /** How plays split across file formats, most played first (four at most), shares 0 to 1. */
  formats: { name: string; share: number }[];
  /** The bit depth and sample rate most plays came at. */
  bitDepth?: number;
  sampleRate?: number;
  /** Share of plays that went to the ten most played artists, 0 to 1. */
  topTenShare: number;
  /** What was added to the library this year, when the server can say. */
  growth?: {
    albums: number;
    songs: number;
    hearted: number;
    /** The songs given a heart this year, the latest first (a dozen at most). */
    loved?: WrappedTrack[];
  };
  /** Every song played this year, most played first: the stories pick their music from it. */
  played: WrappedTrack[];
}

/**
 * The year the card is about: the one going on, except in January, when the
 * one just over is still the one worth a poster.
 */
export function wrappedYear(now = new Date()): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

function stamp(value?: string): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function toTrack(song: Song, plays: number): WrappedTrack {
  const who = song.artists?.length
    ? song.artists
    : [{ id: song.artistId ?? '', name: song.artist ?? '' }];
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    artistIds: who.map((a) => a.id || a.name).filter(Boolean),
    album: song.album,
    albumId: song.albumId,
    coverArt: song.coverArt || song.albumId,
    duration: song.duration ?? 0,
    plays,
    genre: song.genre?.trim() || undefined,
    year: song.year || undefined,
    suffix: song.suffix?.toLowerCase(),
    bitDepth: song.bitDepth,
    samplingRate: song.samplingRate,
  };
}

/** The value most plays came with. */
function mostPlayed(entries: [number | undefined, number][]): number | undefined {
  const by = new Map<number, number>();
  for (const [v, plays] of entries) if (v) by.set(v, (by.get(v) ?? 0) + plays);
  let best: number | undefined;
  let bestPlays = 0;
  for (const [v, p] of by) if (p > bestPlays) [best, bestPlays] = [v, p];
  return best;
}

/** Turns this year's played songs into the numbers the stories and the poster show. */
export function computeWrapped(
  year: number,
  songs: Song[],
  playsOf: (song: Song) => number,
  growth?: WrappedStats['growth'],
): WrappedStats {
  const played = songs
    .map((s) => toTrack(s, playsOf(s)))
    .filter((t) => t.plays > 0)
    .sort((a, b) => b.plays - a.plays);
  const artists = new Map<string, { id?: string; name: string; plays: number }>();
  const albums = new Map<string, WrappedStats['albums'][number]>();
  const genres = new Map<string, { name: string; plays: number }>();
  const decades = new Map<number, number>();
  let seconds = 0;
  let plays = 0;
  let yearSum = 0;
  let yearPlays = 0;
  let knownFormat = 0;
  let lossless = 0;
  const formats = new Map<string, number>();
  for (const song of songs) {
    const n = playsOf(song);
    if (n <= 0) continue;
    const tr = toTrack(song, n);
    plays += n;
    seconds += tr.duration * n;
    const who = song.artists?.length
      ? song.artists
      : [{ id: song.artistId ?? '', name: song.artist ?? '' }];
    for (const a of who) {
      if (!a.name || a.name.toLowerCase() === 'various artists') continue;
      const key = a.id || a.name;
      const cur = artists.get(key);
      if (cur) cur.plays += n;
      else artists.set(key, { id: a.id || undefined, name: a.name, plays: n });
    }
    if (tr.albumId && tr.album) {
      const cur = albums.get(tr.albumId);
      if (cur) {
        cur.plays += n;
        cur.tracksPlayed += 1;
      } else {
        albums.set(tr.albumId, {
          id: tr.albumId,
          name: tr.album,
          artist: song.artist,
          coverArt: tr.coverArt,
          plays: n,
          tracksPlayed: 1,
        });
      }
    }
    if (tr.genre) {
      const key = tr.genre.toLowerCase();
      const cur = genres.get(key);
      if (cur) cur.plays += n;
      else genres.set(key, { name: tr.genre, plays: n });
    }
    if (tr.year && tr.year > 1900) {
      yearSum += tr.year * n;
      yearPlays += n;
      const d = Math.floor(tr.year / 10) * 10;
      decades.set(d, (decades.get(d) ?? 0) + n);
    }
    if (tr.suffix) {
      knownFormat += n;
      if (LOSSLESS.has(tr.suffix)) lossless += n;
      formats.set(tr.suffix, (formats.get(tr.suffix) ?? 0) + n);
    }
  }
  const byPlays = <T extends { plays: number }>(m: Map<string, T>) =>
    [...m.values()].sort((a, b) => b.plays - a.plays);
  const topArtists = byPlays(artists);
  const topTen = topArtists.slice(0, 10).reduce((sum, a) => sum + a.plays, 0);
  const artistPlays = topArtists.reduce((sum, a) => sum + a.plays, 0);
  const losslessTracks = played.filter((t) => t.suffix && LOSSLESS.has(t.suffix));
  return {
    year,
    minutes: Math.round(seconds / 60),
    songs: played.length,
    artistCount: artists.size,
    genreCount: genres.size,
    plays,
    artists: topArtists.slice(0, 10),
    tracks: played.slice(0, TOP),
    albums: byPlays(albums).slice(0, TOP),
    genre: byPlays(genres)[0]?.name,
    genres: byPlays(genres)
      .slice(0, 5)
      .map((g) => g.name),
    decades: [...decades.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([decade, n]) => ({ decade, plays: n })),
    avgYear: yearPlays ? Math.round(yearSum / yearPlays) : undefined,
    lossless: knownFormat ? lossless / knownFormat : undefined,
    formats: [...formats.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, n]) => ({ name: name.toUpperCase(), share: n / knownFormat })),
    bitDepth: mostPlayed(losslessTracks.map((t) => [t.bitDepth, t.plays])),
    sampleRate: mostPlayed(losslessTracks.map((t) => [t.samplingRate, t.plays])),
    topTenShare: artistPlays ? topTen / artistPlays : 0,
    growth,
    played,
  };
}

/**
 * What the library gained this year: albums the server added (it dates each
 * one), the songs on them, and the songs given a heart. Best effort: a server
 * that answers neither leaves the story out.
 */
async function libraryGrowth(year: number): Promise<WrappedStats['growth']> {
  const from = new Date(year, 0, 1).getTime();
  const to = new Date(year + 1, 0, 1).getTime();
  let albums = 0;
  let songs = 0;
  // Servers date an album when they first scan it, so a library set up or
  // rescanned this year looks brand new. Past this many it is an import,
  // not a year of collecting, and the story says nothing true: left out.
  const IMPORT = 3000;
  for (let offset = 0; offset < IMPORT + PAGE; offset += PAGE) {
    const page = await getAlbumList('newest', PAGE, offset);
    let past = false;
    for (const a of page) {
      const at = stamp(a.created);
      if (at == null) continue;
      if (at < from) {
        past = true;
        break;
      }
      if (at >= to) continue;
      albums += 1;
      songs += a.songCount ?? 0;
    }
    if (past || page.length < PAGE) break;
  }
  if (albums >= IMPORT) {
    albums = 0;
    songs = 0;
  }
  const starred = await getStarred().catch(() => null);
  const inYear = (starred?.songs ?? [])
    .map((s) => ({ s, at: stamp(s.starred) }))
    .filter(({ at }) => at != null && at >= from && at < to)
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const hearted = inYear.length;
  if (!albums && !hearted) return undefined;
  const loved = inYear.slice(0, 12).map(({ s }) => toTrack(s, 0));
  return { albums, songs, hearted, loved };
}

/** The top artist's picture, for its story and the poster. */
async function withArtistImage(stats: WrappedStats): Promise<WrappedStats> {
  const first = stats.artists[0];
  if (!first?.id) return stats;
  const info = await getArtistInfo(first.id).catch(() => null);
  if (!info?.imageUrl) return stats;
  return { ...stats, artists: [{ ...first, image: info.imageUrl }, ...stats.artists.slice(1)] };
}

/** Reads the year's plays off the server. `onProgress` gets songs read so far. */
export async function collectWrapped(
  year: number,
  onProgress: (read: number) => void,
  signal?: AbortSignal,
): Promise<WrappedStats> {
  const from = new Date(year, 0, 1).getTime();
  const to = new Date(year + 1, 0, 1).getTime();
  const songs: Song[] = [];
  let read = 0;
  for (let offset = 0; offset < MAX_SONGS; offset += PAGE) {
    if (signal?.aborted) throw new Error('aborted');
    const { songs: page, ordered } = await playedSongsPage(PAGE, offset);
    read += page.length;
    onProgress(read);
    let past = false;
    for (const song of page) {
      const at = stamp(song.played);
      if (at == null || at < from) {
        // Newest first: the first one from before the year ends it.
        if (ordered) {
          past = true;
          break;
        }
        continue;
      }
      if (at < to) songs.push(song);
    }
    if (past || page.length < PAGE) break;
  }
  const growth = await libraryGrowth(year).catch(() => undefined);
  return withArtistImage(computeWrapped(year, songs, (s) => s.playCount ?? 0, growth));
}

/**
 * TEMPORARY: a Wrapped made of random songs from the library, to show the
 * feature without showing anyone's own year. Remove before release.
 */
export async function sampleWrapped(year: number): Promise<WrappedStats> {
  const songs = await getRandomSongs(300);
  // Made-up play counts, steep at the top like real listening is.
  const plays = new Map(songs.map((s, k) => [s.id, Math.max(1, Math.round(240 / (1 + k * 0.35)))]));
  const growth = {
    albums: 40 + Math.floor(Math.random() * 80),
    songs: 600 + Math.floor(Math.random() * 900),
    hearted: 60 + Math.floor(Math.random() * 120),
    loved: songs.slice(-12).map((s) => toTrack(s, 0)),
  };
  return withArtistImage(computeWrapped(year, songs, (s) => plays.get(s.id) ?? 0, growth));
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
  if (first?.image) urls.push(first.image);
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
      artists: stats.artists.slice(0, TOP).map((a) => a.name.slice(0, 120)),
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
