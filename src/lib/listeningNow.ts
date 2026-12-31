import type { NowPlayingEntry } from '@/api/subsonic';

/** Without the playback report a server says nothing of pauses; past this an
 *  entry is taken to be a player that stopped. */
export const STALE_MINUTES = 10;

/** Whether the server's entry still stands for somebody listening. */
export function isListening(e: NowPlayingEntry): boolean {
  // A radio or a podcast has no song behind it that could be played here.
  if (e.song.url || e.state === 'stopped') return false;
  return !!e.state || e.minutesAgo <= STALE_MINUTES;
}

/**
 * What the other users of the server are on, one entry each: playing before
 * paused, most recent first.
 *
 * Names are compared without case, since servers let you log in with any: a
 * user who typed theirs in capitals would be shown as somebody else.
 */
export function othersListening(entries: NowPlayingEntry[], username: string): NowPlayingEntry[] {
  const me = username.toLowerCase();
  const rank = (e: NowPlayingEntry) => (e.state === 'paused' ? 1 : 0);
  const seen = new Set<string>([me]);
  return entries
    .filter((e) => e.username && isListening(e))
    .sort((a, b) => rank(a) - rank(b) || a.minutesAgo - b.minutesAgo)
    .filter((e) => {
      const name = e.username.toLowerCase();
      if (seen.has(name)) return false;
      seen.add(name);
      return true;
    });
}
