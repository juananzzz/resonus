/**
 * Navidrome joins several artists into one display name with " • ", and the
 * app writes its own "·" between the parts of a line, so a song by two artists
 * read "Song · A • B": two kinds of dot on one line, and the second one easily
 * taken for the first. Commas between names are what every other player shows
 * (and what Jellyfin's names already carry), so answers are rewritten to them
 * as they arrive, once, instead of on every screen that prints a name.
 */

/** The fields of a Subsonic item that hold a display name made of artists. */
const NAME_KEYS = ['artist', 'displayArtist', 'displayAlbumArtist', 'displayComposer'];

const SEPARATOR = ' • ';

/** One display name, with Navidrome's separator turned into commas. */
export function commaArtists(name: string): string;
export function commaArtists(name: string | undefined): string | undefined;
export function commaArtists(name: string | undefined): string | undefined {
  return name?.includes(SEPARATOR) ? name.split(SEPARATOR).join(', ') : name;
}

/** Rewrites, in place, every artist display name in a Subsonic answer. */
export function commaArtistsIn(node: unknown): void {
  if (Array.isArray(node)) {
    for (const n of node) commaArtistsIn(n);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  for (const key of NAME_KEYS) {
    const value = obj[key];
    if (typeof value === 'string') obj[key] = commaArtists(value);
  }
  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object') commaArtistsIn(value);
  }
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * A track's artist line on a screen that already names an artist (an album's,
 * or the artist page itself): that artist is left out, so the line names only
 * who joins them, and a track by that artist alone has no line at all. The
 * list of artists is trusted over the joined name when the server sends it;
 * the name is only split where the screen's artist is one of its parts, so a
 * band with a comma in its name stays whole.
 */
export function guestsLine(
  line: string | undefined,
  artists: { name: string }[] | undefined,
  pageArtist: string | undefined,
): string | undefined {
  if (!line || !pageArtist) return line;
  if (same(line, pageArtist)) return undefined;
  if (artists && artists.length > 1) {
    if (!artists.some((a) => same(a.name, pageArtist))) return line;
    return artists.filter((a) => !same(a.name, pageArtist)).map((a) => a.name).join(', ') || undefined;
  }
  const parts = line.split(', ');
  if (parts.length < 2 || !parts.some((p) => same(p, pageArtist))) return line;
  return parts.filter((p) => !same(p, pageArtist)).join(', ') || undefined;
}
