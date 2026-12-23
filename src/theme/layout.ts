/**
 * The part of a theme that says what is where: the tabs, screens of one's own
 * made of blocks, the artist and album pages, what to leave out and what to
 * call things. Plain data like the rest (`theme/custom`): a block names
 * something the app knows how to draw, so a file from anybody can only ever
 * put together pieces that are already here.
 */

/** Tabs the app has; `lib/tabOrigin` says where each one goes. */
export const TAB_NAMES = [
  'index', 'search', 'library', 'explore', 'options', 'browse-albums', 'browse-artists', 'browse-songs',
  'browse-genres', 'browse-podcasts', 'browse-radio',
] as const;

/** Screens a button can open that are no tab. */
export const PAGE_NAMES = ['queue', 'history', 'favorites', 'settings', 'player', 'lyrics'] as const;

/** The shelves of Home, and the two rows over them. */
export const SHELVES = [
  'quickGrid', 'chips', 'discover', 'radios', 'playlists', 'recentlyAdded', 'newReleases', 'recentlyPlayed',
  'mostPlayed', 'mostPlayedSongs', 'recentSongs', 'randomSongs', 'randomAlbums', 'randomArtists', 'savedQueues',
  'podcasts', 'nextEpisode',
] as const;
export type ShelfName = (typeof SHELVES)[number];

export const ALBUMS_FROM = ['newest', 'recent', 'frequent', 'random', 'byYear', 'highest', 'favorites', 'genre'] as const;
export const SONGS_FROM = ['frequent', 'recent', 'random', 'favorites', 'genre', 'playlist'] as const;
export const ARTISTS_FROM = ['random', 'favorites', 'all'] as const;
export const SHAPES = ['row', 'grid', 'list'] as const;
export const TEXT_SIZES = ['small', 'medium', 'large', 'huge'] as const;

export const ARTIST_PIECES = ['popular', 'albums', 'appearsOn', 'about', 'similar'] as const;
export const ALBUM_PARTS = ['artist', 'description', 'info', 'genres'] as const;
/** What a theme can leave out, wherever in the app it is. */
export const HIDEABLE = [
  'homeTitle', 'homeCards', 'showAll', 'songMenu', 'songArtist', 'songNumber', 'miniButton', 'miniProgress',
  'playerSource', 'playerTimes', 'playerHeart',
] as const;
export type Hideable = (typeof HIDEABLE)[number];

type Of<T extends readonly unknown[]> = T[number];

export interface GoTo {
  /** A tab, a page or one of the theme's own screens. */
  to: string;
  label?: string;
  icon?: string;
}

interface Shelf {
  title?: string;
  shape: Of<typeof SHAPES>;
  count: number;
  /** Columns of a grid. */
  columns: number;
}

export type Block =
  | { type: 'shelf'; name: ShelfName; title?: string }
  | ({ type: 'albums'; from: Of<typeof ALBUMS_FROM>; genre?: string } & Shelf)
  | ({ type: 'songs'; from: Of<typeof SONGS_FROM>; genre?: string; playlist?: string } & Shelf)
  | ({ type: 'artists'; from: Of<typeof ARTISTS_FROM> } & Shelf)
  | ({ type: 'playlists' } & Shelf)
  | { type: 'text'; text: string; size: Of<typeof TEXT_SIZES>; align: 'left' | 'center' }
  | { type: 'buttons'; items: GoTo[]; columns: number }
  | { type: 'line' }
  | { type: 'space'; size: number };

export interface OwnScreen {
  id: string;
  title: string;
  blocks: Block[];
}

export interface Layout {
  /** Empty: the ones of the settings. */
  tabs: GoTo[];
  /** Home, block by block. Empty: the one of the settings. */
  home: Block[];
  screens: OwnScreen[];
  artist: {
    header: 'photo' | 'round' | 'none';
    /** Per cent of its usual height. */
    photoHeight: number;
    align: 'left' | 'center';
    albums: 'row' | 'grid';
    order: Of<typeof ARTIST_PIECES>[];
    hidden: Of<typeof ARTIST_PIECES>[];
  };
  album: {
    /** Per cent of its usual size; 0 leaves it out. */
    coverSize: number;
    align: 'left' | 'center';
    hidden: Of<typeof ALBUM_PARTS>[];
  };
  hide: Hideable[];
  /** Any text of the app, in English or as it reads, and what to say instead. */
  labels: Record<string, string>;
}

export const NO_LAYOUT: Layout = {
  tabs: [],
  home: [],
  screens: [],
  artist: { header: 'photo', photoHeight: 100, align: 'left', albums: 'row', order: [...ARTIST_PIECES], hidden: [] },
  album: { coverSize: 100, align: 'left', hidden: [] },
  hide: [],
  labels: {},
};

/** As many screens of one's own as there are routes for them (`custom-1`…). */
export const SCREENS_MAX = 5;
const TABS_MAX = 7;
const BLOCKS_MAX = 30;
const LABELS_MAX = 200;

type Raw = Record<string, unknown>;

const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
const number = (v: unknown, min: number, max: number, or: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : or;
const one = <T extends string>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or);
/** The known ones, in the order given, each once. */
const some = <T extends string>(v: unknown, of: readonly T[]): T[] => [
  ...new Set(list(v).filter((x): x is T => of.includes(x as T))),
];

function goTo(v: unknown, screens: readonly string[]): GoTo | null {
  const r = obj(typeof v === 'string' ? { to: v } : v);
  const known: readonly string[] = [...TAB_NAMES, ...PAGE_NAMES, 'shuffle', ...screens];
  if (typeof r.to !== 'string' || !known.includes(r.to)) return null;
  const out: GoTo = { to: r.to };
  const label = text(r.label, 24);
  if (label) out.label = label;
  if (typeof r.icon === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(r.icon)) out.icon = r.icon;
  return out;
}

const present = <T,>(x: T | null): x is T => x !== null;

function block(v: unknown, screens: readonly string[]): Block | null {
  // A shelf of Home can go by its name alone.
  if (typeof v === 'string') return SHELVES.includes(v as ShelfName) ? { type: 'shelf', name: v as ShelfName } : null;
  const r = obj(v);
  const title = text(r.title, 60);
  const shelf = (shape: Of<typeof SHAPES>, count: number): Shelf => ({
    ...(title ? { title } : null),
    shape: one(r.shape, SHAPES, shape),
    count: number(r.count, 1, 60, count),
    columns: number(r.columns, 1, 5, 2),
  });
  const genre = text(r.genre, 80);
  switch (r.type) {
    case 'shelf':
      return SHELVES.includes(r.name as ShelfName)
        ? { type: 'shelf', name: r.name as ShelfName, ...(title ? { title } : null) }
        : null;
    case 'albums': {
      const from = one(r.from, ALBUMS_FROM, 'newest');
      if (from === 'genre' && !genre) return null;
      return { type: 'albums', from, ...(genre ? { genre } : null), ...shelf('row', 20) };
    }
    case 'songs': {
      const from = one(r.from, SONGS_FROM, 'frequent');
      const playlist = text(r.playlist, 120);
      if ((from === 'genre' && !genre) || (from === 'playlist' && !playlist)) return null;
      return { type: 'songs', from, ...(genre ? { genre } : null), ...(playlist ? { playlist } : null), ...shelf('list', 5) };
    }
    case 'artists':
      return { type: 'artists', from: one(r.from, ARTISTS_FROM, 'random'), ...shelf('row', 12) };
    case 'playlists':
      return { type: 'playlists', ...shelf('row', 20) };
    case 'text': {
      const words = text(r.text, 400);
      return words
        ? { type: 'text', text: words, size: one(r.size, TEXT_SIZES, 'medium'), align: one(r.align, ['left', 'center'], 'left') }
        : null;
    }
    case 'buttons': {
      const items = list(r.items).map((x) => goTo(x, screens)).filter(present).slice(0, 12);
      return items.length > 0 ? { type: 'buttons', items, columns: number(r.columns, 1, 4, 2) } : null;
    }
    case 'line':
      return { type: 'line' };
    case 'space':
      return { type: 'space', size: number(r.size, 4, 200, 24) };
    default:
      return null;
  }
}

/** The layout in a file; what is missing or unknown is left as the app has it. */
export function parseLayout(raw: unknown): Layout {
  const r = obj(raw);
  const reserved: readonly string[] = [...TAB_NAMES, ...PAGE_NAMES, 'shuffle'];
  const seen = new Set<string>();
  const drafts = list(r.screens)
    .map(obj)
    .filter((s) => {
      const ok = typeof s.id === 'string' && /^[a-z0-9-]{1,30}$/.test(s.id) && !reserved.includes(s.id) && !seen.has(s.id);
      if (ok) seen.add(s.id as string);
      return ok;
    })
    .slice(0, SCREENS_MAX);
  const ids = drafts.map((s) => s.id as string);
  const blocks = (v: unknown) => list(v).map((b) => block(b, ids)).filter(present).slice(0, BLOCKS_MAX);

  const tabs: GoTo[] = [];
  for (const x of list(r.tabs)) {
    const tab = goTo(x, ids);
    // Only what can stay open under the bar, and each once.
    const stays = tab && ([...TAB_NAMES, ...ids] as string[]).includes(tab.to);
    if (tab && stays && !tabs.some((t) => t.to === tab.to)) tabs.push(tab);
  }
  tabs.splice(TABS_MAX);
  // Settings have to stay in reach, or there is no way to take the theme off:
  // they are on Home, or a tab of their own.
  if (tabs.length > 0 && !tabs.some((t) => t.to === 'index' || t.to === 'options')) {
    tabs.splice(TABS_MAX - 1);
    tabs.unshift({ to: 'index' });
  }

  const artist = obj(r.artist);
  const order = some(artist.order, ARTIST_PIECES);
  const album = obj(r.album);
  const labels: Record<string, string> = {};
  for (const [from, to] of Object.entries(obj(r.labels)).slice(0, LABELS_MAX)) {
    const words = text(to, 80);
    if (words && from) labels[from] = words;
  }
  return {
    tabs,
    home: blocks(r.home),
    screens: drafts.map((s) => ({ id: s.id as string, title: text(s.title, 40) ?? (s.id as string), blocks: blocks(s.blocks) })),
    artist: {
      header: one(artist.header, ['photo', 'round', 'none'], 'photo'),
      photoHeight: number(artist.photoHeight, 50, 160, 100),
      align: one(artist.align, ['left', 'center'], 'left'),
      albums: one(artist.albums, ['row', 'grid'], 'row'),
      order: [...order, ...ARTIST_PIECES.filter((p) => !order.includes(p))],
      hidden: some(artist.hidden, ARTIST_PIECES),
    },
    album: {
      coverSize: number(album.coverSize, 0, 130, 100),
      align: one(album.align, ['left', 'center'], 'left'),
      hidden: some(album.hidden, ALBUM_PARTS),
    },
    hide: some(r.hide, HIDEABLE),
    labels,
  };
}

/** What a theme calls `english` (which reads `shown` on screen), or undefined. */
export function labelIn(labels: Record<string, string>, english: string, shown: string): string | undefined {
  const own = (key: string) => (Object.prototype.hasOwnProperty.call(labels, key) ? labels[key] : undefined);
  // `Home::tab` is Home to whoever writes the file.
  return own(english) ?? own(english.split('::')[0]) ?? own(shown);
}
