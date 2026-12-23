/**
 * Incognito: listening that leaves no trace. While it is on, nothing is
 * scrobbled or reported to the server as playing, Discord shows nothing, and
 * nothing is added to the history, the recents or the recent searches.
 *
 * A saved setting like any other (Settings › General › Privacy): it stays on
 * until the listener turns it off, closing the app included.
 */
import { useSettings } from './settings';

/** For code outside React: whether this listening should be left unrecorded. */
export function isIncognito(): boolean {
  return useSettings.getState().incognito;
}
