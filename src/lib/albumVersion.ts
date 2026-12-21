/** Where an album's version ("Deluxe edition", MusicBrainz's disambiguation)
 *  shows: after the name, on a line of its own under it, or nowhere (#406). */
export type AlbumVersionDisplay = 'inline' | 'below' | 'hide';

const BRACKETS: Record<string, string> = { '(': ')', '[': ']', '{': '}', '<': '>' };

/** The suffix Navidrome's `appendSuffix` adds to the name for this version. */
function suffixFor(version: string): string {
  return version.length >= 2 && BRACKETS[version[0]] === version[version.length - 1]
    ? ` ${version}`
    : ` (${version})`;
}

/**
 * The name without the version and the version on its own. Navidrome sends
 * both, the name with the version already appended unless its
 * `Subsonic.AppendAlbumVersion` is off.
 */
export function splitAlbumVersion(
  name: string,
  version: string | undefined,
): { name: string; version?: string } {
  const v = version?.trim();
  if (!v) return { name };
  const suffix = suffixFor(v);
  const base = name.endsWith(suffix) && name.length > suffix.length ? name.slice(0, -suffix.length) : name;
  return { name: base, version: v };
}

/** The album's name as the setting wants it in a title. */
export function albumTitle(
  album: { name: string; version?: string },
  mode: AlbumVersionDisplay,
): string {
  const { name, version } = splitAlbumVersion(album.name, album.version);
  return mode === 'inline' && version ? name + suffixFor(version) : name;
}
