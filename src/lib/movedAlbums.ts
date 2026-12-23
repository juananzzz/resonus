/**
 * Albums the mirror holds twice because the server gave them another id.
 *
 * Navidrome can change an album's id and keep its songs' (a retag is enough).
 * The mirror files albums by id, so the old entry stays next to the new one,
 * both with the same songs, and offline the record shows twice.
 *
 * A song is on one album only, so two entries sharing songs are the same record
 * before and after. Which is which is said by the song itself: its row is
 * rewritten every time the server sends it. Pure, so it can be tested.
 */

export interface HeldAlbum {
  id: string;
  songIds: string[];
}

/** Songs found under more than one album: the only ones worth looking up. */
export function sharedSongs(albums: HeldAlbum[]): string[] {
  const owner = new Map<string, string>();
  const shared = new Set<string>();
  for (const a of albums) {
    for (const id of a.songIds) {
      const first = owner.get(id);
      if (first === undefined) owner.set(id, a.id);
      else if (first !== a.id) shared.add(id);
    }
  }
  return [...shared];
}

/**
 * Old album id to the one that replaced it. Only when every song of the old
 * album now says it is on that other one, and that one is held too: an album
 * that lost a few songs to another is still an album.
 */
export function movedAlbums(
  albums: HeldAlbum[],
  albumOf: Map<string, string | undefined>,
): Map<string, string> {
  const held = new Map(albums.map((a) => [a.id, new Set(a.songIds)]));
  const moved = new Map<string, string>();
  for (const a of albums) {
    if (a.songIds.length === 0) continue;
    const to = albumOf.get(a.songIds[0]);
    if (!to || to === a.id) continue;
    const target = held.get(to);
    if (target && a.songIds.every((id) => target.has(id) && albumOf.get(id) === to)) {
      moved.set(a.id, to);
    }
  }
  return moved;
}
