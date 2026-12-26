import { songOver, sourceGoesOn } from '@/lib/queue';
import { usePlayerStore } from '@/store/player';

/**
 * Whether the page at `href` is what is playing, so its big button is the
 * player's play/pause. Not once its songs are over, whether something else
 * follows or the queue ran out: there it starts them again (#413).
 */
export function useIsSource(href: string): boolean {
  return usePlayerStore(
    (s) =>
      s.sourceHref === href &&
      sourceGoesOn(s.queue, s.index, s.repeat) &&
      !(s.index === s.queue.length - 1 && songOver(s)),
  );
}
