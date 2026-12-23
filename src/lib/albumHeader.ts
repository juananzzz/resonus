/**
 * What an album page's header is drawn from: where its discs start and what
 * genres it carries. Shared by the album page and the Appearance preview,
 * which draws the same header from the same album.
 */
import type { Album, Song } from '@/api/subsonic';

/**
 * Disc headers by song index (multi-disc albums). Labels each disc with its
 * title (`discTitles`) or "Disc N" as fallback, on the first track of each
 * disc. Only if 2+ discs, or a single one with an explicit title (mimics
 * Navidrome).
 *
 * `discNumber` is optional in Subsonic and many albums don't include it (track
 * numbers reset by the `track` tag, not `discnumber`). Hence: if `discNumber`
 * distinguishes discs, it's used; otherwise cuts are inferred by the track
 * number reset (a track with a lower `track` than the previous one opens a new
 * disc). Inferred discs are numbered 1, 2, 3… which usually matches
 * `discTitles` if the album has them.
 */
export function discHeadersFor(
  songs: Song[],
  discTitles: { disc: number; title: string }[] | undefined,
  enabled: boolean,
  fallbackLabel: (disc: number) => string,
): Record<number, string> | undefined {
  if (!enabled || songs.length === 0) return undefined;
  // Navidrome sends `discTitles` with `title: ""` when the disc has no real
  // subtitle; treat empty as absent to fall through to "Disc N".
  const titleOf = (disc: number) => {
    const title = discTitles?.find((d) => d.disc === disc)?.title?.trim();
    return title ? title : undefined;
  };

  const firstIndex = new Map<number, number>();
  const variedDisc = new Set(songs.map((s) => s.discNumber ?? 1)).size >= 2;
  if (variedDisc) {
    songs.forEach((s, i) => {
      const disc = s.discNumber ?? 1;
      if (!firstIndex.has(disc)) firstIndex.set(disc, i);
    });
  } else {
    // Without useful discNumber: each track number reset opens a new disc.
    let disc = 1;
    let prevTrack = -Infinity;
    songs.forEach((s, i) => {
      const track = s.track;
      if (i > 0 && track != null && track > 0 && track < prevTrack) disc += 1;
      if (!firstIndex.has(disc)) firstIndex.set(disc, i);
      if (track != null && track > 0) prevTrack = track;
    });
  }

  const discs = [...firstIndex.keys()];
  const singleTitled = discs.length === 1 && titleOf(discs[0]) != null;
  if (discs.length < 2 && !singleTitled) return undefined;
  const headers: Record<number, string> = {};
  for (const disc of discs) headers[firstIndex.get(disc)!] = titleOf(disc) ?? fallbackLabel(disc);
  return headers;
}

/**
 * Genres of the album: the server's list when it sends one (OpenSubsonic
 * `genres`, or the single Subsonic `genre`), and otherwise gathered from the
 * songs, which is where the tags really live — an album can perfectly well
 * carry two genres across its tracks.
 *
 * Deduped ignoring case and trimmed, so "Rock" on one track and "rock " on
 * another are one chip.
 *
 * The cap is only there so a library with a tag per track can't put a
 * thousand chips in a header that doesn't virtualize them: the row scrolls
 * sideways, so nothing below it moves however many there are, and whoever
 * tagged a record with a dozen genres meant all twelve (#104). Six of them,
 * which is what this used to show, is a number small enough to be reached by
 * accident.
 */
const MAX_GENRES = 50;

export function albumGenres(album: Album, songs: Song[]): string[] {
  const raw = [
    ...(album.genres ?? []).map((g) => g.name),
    ...(album.genre ? [album.genre] : []),
    // Every genre of each track, not just the first: `genre` is the single one
    // plain Subsonic has room for, and a track tagged "Rock; Pop" only ever
    // handed over "Rock" through it.
    ...songs.flatMap((s) => [...(s.genres ?? []).map((g) => g.name), s.genre ?? '']),
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of raw) {
    const clean = name.trim();
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    out.push(clean);
    if (out.length === MAX_GENRES) break;
  }
  return out;
}
