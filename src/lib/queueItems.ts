/**
 * What the queue screen lists: the songs from `start` on, and the titles of its
 * sections between them. A title is an item of its own, so a song dragged from
 * under it leaves it where it is (#418).
 */
import type { Song } from '@/api/subsonic';

export type QueueItem =
  | { key: string; title: string; gap: boolean }
  /** `abs` is its position in the queue. */
  | { key: string; song: Song; abs: number };

export function queueItems(
  queue: Song[],
  start: number,
  keys: string[],
  titleFor: (abs: number) => string | null,
): QueueItem[] {
  const items: QueueItem[] = [];
  let titles = 0;
  for (let abs = start; abs < queue.length; abs++) {
    const title = titleFor(abs);
    if (title) items.push({ key: `title#${titles++}`, title, gap: items.length > 0 });
    items.push({ key: keys[abs] ?? `${queue[abs].id}-${abs}`, song: queue[abs], abs });
  }
  return items;
}

/** The queue position of the item dragged from `from` and dropped at `to`: the songs it lands behind. */
export function dropPosition(items: QueueItem[], start: number, from: number, to: number): number {
  const rest = items.filter((_, i) => i !== from);
  return start + rest.slice(0, to).filter((it) => 'song' in it).length;
}
