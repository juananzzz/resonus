/**
 * Whether a hand may rewrite a playlist on the server.
 *
 * Two things say it, and servers disagree about which of them they tell you.
 *  Whose list it is comes as the owner, and a server that sends no owner says
 *  nothing rather than "nobody", which counts as yours - the Library filters
 *  its lists by exactly that, so the rule cannot live in that screen and be
 *  written again in another. Whether the list has an order of yours to rewrite
 *  at all comes as `readonly` on the servers that speak OpenSubsonic: a smart
 *  playlist's songs come out of the rules it was built with on the server, so
 *  moving a row in one would not move a song but ask the server to forget its
 *  rules, and a list somebody else owns is only ever read to you.
 */
import type { Playlist } from '@/api/subsonic';

/**
 * The same account, whatever case each side happens to write it in.
 *
 * A server answers with the username as it stores it, which is not always the
 * one that was typed to log in. Log in as "Juan" against a server holding
 * "juan" and an exact comparison makes every one of your own playlists
 * somebody else's: the picker offers none of them and "Add to playlist" comes
 * up empty, while creating one still works, because that asks nobody (#373).
 *
 * Case-insensitive, accent-sensitive: "José" and "Jose" are two people.
 *
 * Folded by hand rather than through `localeCompare`'s `sensitivity`: an
 * engine that ignores that option would answer exactly as before and put the
 * bug back without a word. `toLowerCase` is in every engine, and locale-
 * independent, which is what a username wants.
 */
export function sameUser(owner: string, username: string | undefined): boolean {
  if (username === undefined) return false;
  return owner.trim().toLowerCase() === username.trim().toLowerCase();
}

/** Yours, both for the server that says so and for the one that says nothing. */
export function isMine(
  playlist: Playlist | undefined,
  username: string | undefined,
): boolean {
  return !playlist?.owner || sameUser(playlist.owner, username);
}

/** Whether a hand may rewrite the list: it is yours, and the server did not
 *  say it cannot be edited.
 */
export function isEditable(
  playlist: Playlist | undefined,
  username: string | undefined,
): boolean {
  return !playlist?.readonly && isMine(playlist, username);
}
