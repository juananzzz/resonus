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
