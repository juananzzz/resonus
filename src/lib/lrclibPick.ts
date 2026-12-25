/** What LRCLIB answers for a recording, as far as it is read here. */
export interface LrclibResult {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
  /** Seconds. */
  duration?: number | null;
}

/** How far apart two lengths can be and still be the same recording. */
const SAME_SEC = 4;

export function lyricsOf(r: LrclibResult | undefined): string | null {
  if (!r || r.instrumental) return null;
  return r.syncedLyrics?.trim() || r.plainLyrics?.trim() || null;
}

/**
 * The lyrics to take from a search by name, which finds every version of a
 * song. Timed ones only from a recording as long as this one: those of a live
 * take run out of step. From any other, the words alone.
 */
export function pickLyrics(results: LrclibResult[], duration?: number): string | null {
  if (!duration) return results.map(lyricsOf).find(Boolean) ?? null;
  const off = (r: LrclibResult) => (r.duration ? Math.abs(r.duration - duration) : Infinity);
  const near = results.filter((r) => off(r) <= SAME_SEC).sort((a, b) => off(a) - off(b));
  const synced = near.find((r) => !r.instrumental && r.syncedLyrics?.trim());
  if (synced) return lyricsOf(synced);
  for (const r of [...near, ...results]) {
    if (r.instrumental) continue;
    const words = r.plainLyrics?.trim() || r.syncedLyrics?.replace(/\[[\d:.]+\] ?/g, '').trim();
    if (words) return words;
  }
  return null;
}
