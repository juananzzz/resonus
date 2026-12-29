/**
 * What Android Auto shows: its tabs, and what its Home holds, in order. The
 * saved half of Settings › Android Auto; `carAutoTree` builds the menu from it.
 */
export type CarTabKey = 'home' | 'recents' | 'library' | 'playlists' | 'albums' | 'artists' | 'favorites';
export type CarHomeKey = 'shuffle' | 'favorites' | 'recent' | 'added' | 'frequent' | 'playlists' | 'albums' | 'artists';

export interface CarItem<K extends string> {
  key: K;
  enabled: boolean;
}

/** Tabs Android Auto draws; it drops the rest. */
export const CAR_TABS_MAX = 4;

export const DEFAULT_CAR_TABS: CarItem<CarTabKey>[] = [
  { key: 'home', enabled: true },
  { key: 'recents', enabled: true },
  { key: 'library', enabled: true },
  { key: 'favorites', enabled: false },
  { key: 'playlists', enabled: false },
  { key: 'albums', enabled: false },
  { key: 'artists', enabled: false },
];

export const DEFAULT_CAR_HOME: CarItem<CarHomeKey>[] = [
  { key: 'shuffle', enabled: true },
  { key: 'favorites', enabled: true },
  { key: 'added', enabled: true },
  { key: 'frequent', enabled: true },
  { key: 'recent', enabled: false },
  { key: 'playlists', enabled: false },
  { key: 'albums', enabled: false },
  { key: 'artists', enabled: false },
];

/** The saved list with what it does not know dropped and what it lacks added. */
export function normalizeCarItems<K extends string>(raw: unknown, defaults: CarItem<K>[]): CarItem<K>[] {
  const left = new Map(defaults.map((d) => [d.key, d]));
  const out: CarItem<K>[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const def = left.get(item?.key);
    if (!def) continue;
    left.delete(def.key);
    out.push({ key: def.key, enabled: typeof item.enabled === 'boolean' ? item.enabled : def.enabled });
  }
  return [...out, ...[...left.values()].map((d) => ({ ...d }))];
}

/** The tabs to draw. Home is always one of them. */
export function carTabs(items: CarItem<CarTabKey>[]): CarTabKey[] {
  const on = items.filter((i) => i.enabled || i.key === 'home').map((i) => i.key);
  // Past the limit Home still counts: the last of the others gives way.
  while (on.length > CAR_TABS_MAX) on.splice(on[on.length - 1] === 'home' ? on.length - 2 : on.length - 1, 1);
  return on;
}
