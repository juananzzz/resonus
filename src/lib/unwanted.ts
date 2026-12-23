/**
 * What the listener has rated low enough not to be offered (#61).
 *
 * The rule is the artist first, then the album, then the song: rating an
 * artist is enough to leave out everything of theirs, without going through
 * two hundred songs. What has no rating is never left out.
 *
 * It only ever applies to what the app picks by itself (shuffle, mixes,
 * radios, autoplay, Home). Lists show what they hold, and a song that is
 * tapped plays.
 */
import type { Album, Song } from '@/api/subsonic';

/** Ratings by id. Each kind apart: some servers number them separately. */
export interface Ratings {
  artists: Record<string, number>;
  albums: Record<string, number>;
  songs: Record<string, number>;
}

/** A rating at or under the limit. A limit of 0 is the filter turned off. */
function low(rating: number | undefined, max: number): boolean {
  return max > 0 && rating != null && rating > 0 && rating <= max;
}

export function artistIsLow(
  artist: { id: string; userRating?: number },
  ratings: Ratings,
  max: number,
): boolean {
  return low(ratings.artists[artist.id] ?? artist.userRating, max);
}

/**
 * Who a record is filed under. Its main artist only: a song by somebody you
 * like is not left out because of who sings a verse on it.
 */
function mainArtists(item: Pick<Album & Song, 'artistId' | 'albumArtists'>): string[] {
  return [item.artistId, item.albumArtists?.[0]?.id].filter((id): id is string => !!id);
}

export function albumIsLow(
  album: Pick<Album, 'id' | 'artistId' | 'userRating'> & { albumArtists?: { id: string }[] },
  ratings: Ratings,
  max: number,
): boolean {
  if (max <= 0) return false;
  return (
    mainArtists(album as Album & Song).some((id) => low(ratings.artists[id], max)) ||
    low(ratings.albums[album.id] ?? album.userRating, max)
  );
}

/**
 * `spare` is an artist whose own rating does not count: the one a radio or a
 * mix was asked for, which would otherwise be a radio of everybody else.
 */
export function songIsLow(song: Song, ratings: Ratings, max: number, spare?: string): boolean {
  if (max <= 0) return false;
  return (
    mainArtists(song as Album & Song).some((id) => id !== spare && low(ratings.artists[id], max)) ||
    (!!song.albumId && low(ratings.albums[song.albumId], max)) ||
    low(ratings.songs[song.id] ?? song.userRating, max)
  );
}

/**
 * The songs of a list that is about to be shuffled, without the unwanted ones.
 *
 * Shuffling an artist rated low was asked for by hand, and leaving nothing
 * would make the button look broken. So the rule gives way from the outside
 * in: the artist's rating, then the album's, and with every song of the list
 * rated low, all of them play.
 */
export function forShuffle(songs: Song[], ratings: Ratings, max: number): Song[] {
  if (max <= 0) return songs;
  const rules: Ratings[] = [
    ratings,
    { ...ratings, artists: {} },
    { artists: {}, albums: {}, songs: ratings.songs },
  ];
  for (const rule of rules) {
    const kept = songs.filter((s) => !songIsLow(s, rule, max));
    if (kept.length > 0) return kept.length === songs.length ? songs : kept;
  }
  return songs;
}

/**
 * Asks for random songs until there are `size` wanted ones or nearly, a few
 * times at most: a library where most is rated low gives what it has, and a
 * couple of songs short of two hundred is not worth another request.
 */
export async function fillWanted(
  size: number,
  ask: (size: number) => Promise<Song[]>,
  wanted: (song: Song) => boolean,
  rounds = 3,
): Promise<Song[]> {
  const out: Song[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rounds && out.length < size * 0.9; i++) {
    let batch: Song[];
    try {
      batch = await ask(size);
    } catch (e) {
      // The first one failing is the answer; a later one leaves what there is.
      if (i === 0) throw e;
      break;
    }
    const fresh = batch.filter((s) => !seen.has(s.id));
    for (const s of fresh) {
      seen.add(s.id);
      if (wanted(s) && out.length < size) out.push(s);
    }
    // The library has no more than this, or the same songs came back.
    if (batch.length < size / 2 || fresh.length === 0) break;
  }
  return out;
}

/**
 * The ratings a server answered with, over the ones already here. `answer` is
 * null when it could not say, and what was known stays. `mine` are the ids
 * rated on this phone while it was being asked, or not uploaded yet: the
 * server's word on those is the old one.
 */
export function mergeRatings(
  before: Record<string, number>,
  answer: Record<string, number> | null,
  mine: Iterable<string>,
): Record<string, number> {
  if (!answer) return before;
  const out = { ...answer };
  // Set back to none here: the app's copies may still say otherwise.
  for (const [id, n] of Object.entries(before)) if (n === 0) out[id] ??= 0;
  for (const id of mine) if (id in before) out[id] = before[id];
  return out;
}
