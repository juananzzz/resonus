/**
 * Whether a file whose tags are already known has to be read again on a forced
 * rescan: only when its date moved since it was read last time. A date that
 * cannot be read (0) keeps the stored tags, which is the point of the change,
 * since SAF does not always hand its date over with the listing (#338).
 */
export function songNeedsReread(known: { addedAt?: number }, mtime: number): boolean {
  return mtime > 0 && mtime !== (known.addedAt ?? 0);
}

/**
 * Bumped when the scan learns to read something it used to miss, so the songs
 * an older scan could not read are read again once rather than waiting for
 * somebody to think of it. 2: M4A and FLAC tags (#249). 3: ID3v2.2, the tags
 * iTunes wrote for years.
 */
export const TAG_READER = '3';
const NON_ID3 = /\.(m4a|mp4|alac|flac)$/i;
const MP3 = /\.mp3$/i;

/**
 * Whether a song in a catalog made by an older `reader` may be filed under its
 * file name only because that reader could not read its tags. For an MP3 the
 * sign of it is having no artist.
 */
export function missedByReader(song: { uri?: string; artist?: string }, reader: string | null): boolean {
  const uri = song.uri ?? '';
  if (reader !== '2' && NON_ID3.test(uri)) return true;
  return MP3.test(uri) && !song.artist;
}
