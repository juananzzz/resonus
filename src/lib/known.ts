/**
 * What the app already knows about an album or an artist from the lists it has
 * loaded: the card that was tapped had the cover and the name, so the screen
 * it opens can show them at once and only wait for the rest.
 */
import type { Album, Artist } from '@/api/subsonic';
import { queryClient } from '@/lib/query';

type Item = Record<string, unknown>;

/** Lists whose items have a name and an id too, and are neither. */
const OTHER = /playlist|podcast|radio|genre$|genres|jam/i;

function find(value: unknown, matches: (item: Item) => boolean, depth = 0): Item | undefined {
  if (!value || typeof value !== 'object' || depth > 3) return undefined;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (Array.isArray(item)) {
        const hit = find(item, matches, depth + 1);
        if (hit) return hit;
      } else if (item && typeof item === 'object') {
        if (matches(item as Item)) return item as Item;
        // The pages of an endless list, which are not items themselves.
        if (!('id' in item)) {
          const hit = find(item, matches, depth + 1);
          if (hit) return hit;
        }
      }
    }
    return undefined;
  }
  for (const inner of Object.values(value)) {
    if (!inner || typeof inner !== 'object') continue;
    const hit =
      !Array.isArray(inner) && matches(inner as Item) ? (inner as Item) : find(inner, matches, depth + 1);
    if (hit) return hit;
  }
  return undefined;
}

function search(matches: (item: Item) => boolean): Item | undefined {
  for (const query of queryClient.getQueryCache().getAll()) {
    if (query.state.data === undefined || OTHER.test(String(query.queryKey[0]))) continue;
    const hit = find(query.state.data, matches);
    if (hit) return hit;
  }
  return undefined;
}

/** An album is told from the rest by what only it carries: ids alone repeat
 *  between kinds on servers that number them. */
export function knownAlbum(id: string): Album | undefined {
  return search(
    (x) =>
      x.id === id &&
      typeof x.name === 'string' &&
      !('title' in x && 'albumId' in x) &&
      !('albumCount' in x) &&
      !('owner' in x) &&
      ('songCount' in x || 'artistId' in x),
  ) as Album | undefined;
}

export function knownArtist(id: string): Artist | undefined {
  return search(
    (x) =>
      x.id === id &&
      typeof x.name === 'string' &&
      'albumCount' in x &&
      !('songCount' in x) &&
      !('artistId' in x),
  ) as Artist | undefined;
}
