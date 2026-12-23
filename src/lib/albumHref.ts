/**
 * The album screen of a song, carrying the song along.
 *
 * Offline, an album is found by the id its downloaded songs were saved
 * under. A song in the queue can carry a newer id for the same album: the
 * server gave the album a new one after it was downloaded (Navidrome does on
 * some rescans), and the queue kept what the server said last. With the song
 * along, the screen can find the album through the song's own download when
 * the id finds nothing (#388).
 */
export function albumHref(song: { id: string; albumId?: string }): string {
  return `/album/${song.albumId}?song=${encodeURIComponent(song.id)}`;
}
