/**
 * Builds the Android Auto browse tree from the data layer (online Subsonic
 * or offline local, interchangeably) and resolves what to play when the car
 * taps an item.
 *
 * The tree is a flat parentId → children map pushed in full to the native
 * module (`setNodes`), because the native service doesn't fetch: it reads
 * from the cached tree. Missing albums are filled on demand when opened.
 *
 * Adapted from the wavio pattern (github.com/Joel-Mercier/wavio, MIT).
 */
import { AppState } from 'react-native';

import * as data from '@/api/data';
import { type Album, type Artist, type Playlist, type Song } from '@/api/subsonic';
import { songsLabel, tg } from '@/i18n';
import { queryClient } from '@/lib/query';
import { profileScopeId } from '@/store/auth';
import { useLastPlayed } from '@/store/lastPlayed';
import { usePlayerStore } from '@/store/player';
import { albumWanted, ratingsReady } from '@/store/ratings';
import { useSettings } from '@/store/settings';
import { type CarNode, type CarTree } from './carAuto';
import { type CarHomeKey, carTabs, type CarTabKey } from './carLayout';

const ROOT = 'root';
const HOME_SIZE = 15;

/** An album's tracklist, shared with the album screen's own query rather than
 *  fetched a second time for the car. */
function albumDetail(id: string): Promise<{ songs: Song[] }> {
  return queryClient.fetchQuery({ queryKey: ['album', id], queryFn: () => data.getAlbum(id) });
}

/** The same, for a playlist and the playlist screen's query. */
function playlistDetail(id: string): Promise<{ songs: Song[] }> {
  return queryClient.fetchQuery({ queryKey: ['playlist', id], queryFn: () => data.getPlaylist(id) });
}
/**
 * Requests at once while filling the tree. Android sends five to one host at a
 * time, so four left whoever was using the app one, and opening an album
 * waited behind a car that is mostly not there. Two while the app is on screen;
 * four when it is not, which is the car with the phone in a pocket.
 */
function concurrency(): number {
  return AppState.currentState === 'active' ? 2 : 4;
}
/**
 * Ceilings for what gets fetched ahead of a car that may never be plugged in.
 * Everything above them still appears in the browse tree; what it doesn't have
 * yet is the list of songs inside, which is loaded when the album is opened.
 */
const MAX_PREFETCH_ALBUMS = 40;
const MAX_PREFETCH_ARTISTS = 15;
const MAX_PREFETCH_PLAYLISTS = 20;
const MAX_ARTIST_ALBUMS = 5;

// ── Snapshot to resolve taps without refetching data ─────────────────────────
const songById = new Map<string, Song>();
/** parentId → track mediaIds (in order) to queue the collection on tap. */
const parentTracks = new Map<string, string[]>();
/** Collection id → what it is called, to name the source a car started. */
const nodeTitles = new Map<string, string>();
/** The account these three were filled from. They are thrown away when it
 *  changes and only then: a rebuild of the lists alone knows nothing about
 *  any album's songs, and emptying them there left a tap in the car with no
 *  way to tell which collection the song it was handed belongs to. */
let mapsProfile: string | null = null;
/** Fetches that failed, ever: what a build compares to know it is whole. */
let failures = 0;

/** Runs `fn` over `items` with at most `n` in parallel (avoids 429). */
async function mapConcurrent<T>(items: T[], n: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx]);
    }
  });
  await Promise.all(workers);
}

// Track mediaId embeds its parent to know which collection to queue.
function trackMediaId(parentId: string, songId: string): string {
  return `track|${parentId}|${songId}`;
}

function art(id: string | undefined): string | undefined {
  return data.coverArtUrl(id, data.COVER.card);
}

/**
 * One of our own icons for a row that leads somewhere rather than to a song.
 * The native side turns this into a resource uri of the running package, and
 * the car tints the white drawable to whatever its theme is (`VD-2`). Without
 * one, a category row is bare text, and telling four of those apart at a
 * glance means reading them.
 */
function icon(name: string): string {
  return `res://${name}`;
}

function songNode(s: Song, parentId: string): CarNode {
  songById.set(s.id, s);
  return {
    id: trackMediaId(parentId, s.id),
    title: s.title || tg('Unknown title'),
    subtitle: s.artist,
    artworkUrl: art(s.coverArt ?? s.albumId),
    playable: true,
  };
}

function albumNode(a: Album): CarNode {
  nodeTitles.set(`album:${a.id}`, a.name);
  return {
    id: `album:${a.id}`,
    title: a.name,
    subtitle: a.artist,
    artworkUrl: art(a.coverArt ?? a.id),
    playable: false,
    contentStyle: 'list',
    mediaType: 'album',
  };
}

function playlistNode(p: Playlist): CarNode {
  nodeTitles.set(`playlist:${p.id}`, p.name);
  return {
    id: `playlist:${p.id}`,
    title: p.name,
    // Who it belongs to, which is what tells two lists of the same name apart
    // on a shared server. Falls back to the length for servers that send no
    // owner at all.
    subtitle:
      p.owner ||
      (p.songCount != null ? songsLabel(p.songCount, useSettings.getState().language) : undefined),
    artworkUrl: art(p.coverArt ?? p.id),
    playable: false,
    contentStyle: 'list',
    mediaType: 'playlist',
  };
}

function artistNode(a: Artist): CarNode {
  nodeTitles.set(`artist:${a.id}`, a.name);
  return {
    id: `artist:${a.id}`,
    title: a.name,
    artworkUrl: art(a.coverArt ?? a.id),
    playable: false,
    contentStyle: 'list',
    mediaType: 'artist',
  };
}

/**
 * Newest played first, and whatever was never played keeps the order the
 * server sent. The car's lists are long and what you put on last week is a
 * better guess at what you want now than wherever the alphabet left it.
 */
function byLastPlayed<T>(items: T[], href: (item: T) => string): T[] {
  const { times } = useLastPlayed.getState();
  return items
    .map((item, i) => ({ item, i, ts: times[href(item)] ?? 0 }))
    .sort((a, b) => b.ts - a.ts || a.i - b.i)
    .map((x) => x.item);
}

/** How many go in the Recents tab. A screenful is three rows of five. */
const RECENTS_SIZE = 20;

/** What each kind of source is called under its tile. */
const KIND_LABEL = { album: 'Album', artist: 'Artist', playlist: 'Playlist' } as const;

/**
 * The Recents tab: what was last played, newest first, whatever kind it is.
 *
 * Read straight from the store the Library's "Recents" order and Home's grid
 * already use, so it needs nothing from the server: the name was written down
 * when it played and the cover comes from the id inside the href. Songs are
 * left out — what gets played again is the album or the playlist it came from,
 * and a car full of single tracks is a worse thing to steer through.
 */
function recentNodes(): CarNode[] {
  const { times, names } = useLastPlayed.getState();
  const nodes: CarNode[] = [];
  for (const [href] of Object.entries(times).sort((a, b) => b[1] - a[1])) {
    if (nodes.length >= RECENTS_SIZE) break;
    const [, kind, id] = href.split('/');
    const name = names[href];
    if (!name || !id || !(kind in KIND_LABEL)) continue;
    const type = kind as keyof typeof KIND_LABEL;
    nodeTitles.set(`${type}:${id}`, name);
    nodes.push({
      id: `${type}:${id}`,
      title: name,
      subtitle: tg(KIND_LABEL[type]),
      artworkUrl: art(id),
      playable: false,
      contentStyle: 'list',
      mediaType: type,
    });
  }
  return nodes;
}

/**
 * Home's shelves. Their covers are shown straight, under a heading, instead of
 * behind a folder each: a driver reaching for music should be looking at the
 * records, not at the names of two drawers.
 *
 * Titles are resolved inside buildBrowseTree (i18n is loaded by then).
 */
const HOME_SHELVES: { key: CarHomeKey; type: 'newest' | 'frequent'; titleKey: string }[] = [
  { key: 'added', type: 'newest', titleKey: 'Recently added' },
  { key: 'frequent', type: 'frequent', titleKey: 'Most played' },
];

/** The layout chosen in Settings › Android Auto, as one comparable string. */
export function carLayoutKey(): string {
  const { carTabs: tabs, carHome } = useSettings.getState();
  const on = carHome.filter((i) => i.enabled).map((i) => i.key);
  return `${carTabs(tabs).join()}|${on.join()}`;
}

/** How many covers each shelf puts on Home. The tab is scrolled, not read. */
const HOME_SHELF_SIZE = 10;

/** Plays songs picked at random, resolved only when it is tapped. */
const SHUFFLE_ID = 'shuffle:all';
/** How many it queues. Enough for a drive without asking again. */
const SHUFFLE_SONGS = 100;

/**
 * The whole browse tree, or only its lists.
 *
 * Filling it in means asking the server for the songs of every album on the
 * shelves and every favourite, plus each favourite artist's albums and their
 * songs. That was happening within a second of every launch, whether or not a
 * car was ever going to be plugged in, and it is dozens of requests before the
 * app has finished opening (#50). The lists themselves are nearly free: they
 * come from the same queries the app has already made.
 *
 * So the lists go up straight away and the songs follow later, once the app is
 * done starting or as soon as a car is plugged in. A tree without the songs is
 * marked `partial` and the native side lays it over the one it already has,
 * rather than taking it for the whole library: it was replacing the songs of
 * every album with nothing, in memory and in the snapshot it keeps for a car
 * that starts the service on its own.
 */
export async function buildBrowseTree(deep = true): Promise<CarTree> {
  const profile = profileScopeId();
  // A full build bounds these maps. A later tap on a native-cached album can
  // restore its track map from the shared album query via buildAlbumChildren.
  if (deep || profile !== mapsProfile) {
    songById.clear();
    parentTracks.clear();
    nodeTitles.clear();
  }
  mapsProfile = profile;
  const tree: Record<string, CarNode[]> = {};

  // Root: the tabs, no more than the four Android Auto draws. The ones that
  // are a collection are the same nodes Library opens onto.
  const { carTabs: tabItems, carHome } = useSettings.getState();
  const tabs: Record<CarTabKey, () => CarNode> = {
    home: () => ({ id: 'tab:home', title: tg('Home'), playable: false, contentStyle: 'list', artworkUrl: icon('ic_car_home') }),
    recents: () => ({ id: 'tab:recents', title: tg('Recents'), playable: false, contentStyle: 'grid', artworkUrl: icon('ic_car_recent') }),
    library: () => ({ id: 'tab:library', title: tg('Library'), playable: false, contentStyle: 'list', artworkUrl: icon('ic_car_library') }),
    favorites: () => ({ id: 'favorites', title: tg('Favorites'), playable: false, contentStyle: 'list', artworkUrl: icon('ic_car_favorites') }),
    playlists: () => ({ id: 'lib:playlists', title: tg('Playlists'), playable: false, contentStyle: 'grid', artworkUrl: icon('ic_car_playlists') }),
    albums: () => ({ id: 'lib:albums', title: tg('Albums'), playable: false, contentStyle: 'grid', artworkUrl: icon('ic_car_albums') }),
    artists: () => ({ id: 'lib:artists', title: tg('Artists'), playable: false, contentStyle: 'grid', artworkUrl: icon('ic_car_artists') }),
  };
  tree[ROOT] = carTabs(tabItems).map((key) => tabs[key]());
  const homeOn = carHome.filter((i) => i.enabled).map((i) => i.key);
  const homeShelves = HOME_SHELVES.filter((s) => homeOn.includes(s.key));
  tree['tab:home'] = [];
  tree['tab:recents'] = recentNodes();
  // Library: two ways in, each opening onto a grid of covers. A list of two
  // rows is cheap to read at a glance, which a grid of two tiles would not be.
  tree['tab:library'] = [tabs.playlists(), tabs.albums()];

  // Which albums get their songs fetched, in the order they deserve them. The
  // cap further down cuts the tail of this, and it was cutting the wrong end:
  // the starred albums went in last, behind up to fifty ids from the recents
  // and the shelves, so the one grid Library opens onto was the one whose
  // albums opened onto nothing.
  //
  // Recents lead all the same: what was played last is the likeliest thing to
  // be tapped again.
  const albumIds = new Set<string>(
    tree['tab:recents'].filter((n) => n.mediaType === 'album').map((n) => n.id.slice('album:'.length)),
  );

  // Home's shelves. Through the query cache, with the keys the screens use:
  // Home asks for these very lists, and the car was asking again for its own
  // copy on every launch. Whoever gets there first pays; the other reads it.
  await ratingsReady();
  // With no answer, what the screens still have of a list.
  let missing = 0;
  const kept = <T>(key: string[], empty: T) => (): T => {
    const had = queryClient.getQueryData<T>(key);
    if (had === undefined) missing += 1;
    return had ?? empty;
  };
  const shelves = await Promise.all(
    homeShelves.map(async (s) => {
      const albums = await queryClient
        .fetchQuery({
          queryKey: ['albumList', s.type],
          queryFn: () => data.getAlbumList(s.type, HOME_SIZE),
        })
        .catch(kept(['albumList', s.type], [] as Album[]));
      return { key: s.key, title: tg(s.titleKey), albums: albums.filter(albumWanted).slice(0, HOME_SHELF_SIZE) };
    }),
  );
  if (profile !== profileScopeId()) return { nodes: {}, profile };

  // What the tabs land on: favourite songs, playlists, starred albums and
  // starred artists. Folders are left out, as they were before: a handful of
  // server roots is nothing to hand a driver.
  const [starred, playlists] = await Promise.all([
    queryClient
      .fetchQuery({ queryKey: ['starred'], queryFn: () => data.getStarred() })
      .catch(kept(['starred'], { songs: [] as Song[], albums: [] as Album[], artists: [] as Artist[] })),
    // The same query the Library and the Home grid ask for: in the car it is
    // free, since by the time this runs somebody has usually paid for it.
    queryClient
      .fetchQuery({ queryKey: ['playlists'], queryFn: () => data.getPlaylists() })
      .catch(kept(['playlists'], [] as Playlist[])),
  ]);
  if (profile !== profileScopeId()) return { nodes: {}, profile };
  // The server is out of reach: empty lists would take the place of the ones
  // the car has kept.
  if (missing === homeShelves.length + 2) {
    delete tree['tab:home'];
    return { nodes: tree, partial: true, profile, failed: true };
  }

  // Favourites lead the playlists: they are the one list nobody made and
  // everybody plays, and on a phone they sit above them too.
  const favoritesNode: CarNode = {
    id: 'favorites',
    title: tg('Favorites'),
    subtitle: songsLabel(starred.songs.length, useSettings.getState().language),
    artworkUrl: icon('ic_car_favorites'),
    playable: false,
    contentStyle: 'list',
    mediaType: 'playlist',
  };
  tree['lib:playlists'] = [
    favoritesNode,
    ...byLastPlayed(playlists, (p) => `/playlist/${p.id}`).map(playlistNode),
  ];

  tree['favorites'] = starred.songs.map((s) => songNode(s, 'favorites'));
  parentTracks.set('favorites', tree['favorites'].map((n) => n.id));

  const starredAlbums = byLastPlayed(starred.albums, (a) => `/album/${a.id}`);
  tree['lib:albums'] = starredAlbums.map(albumNode);
  // Behind the recents and ahead of the shelves, in the order the grid shows
  // them. And of a shelf only what it shows, not the whole list it was cut
  // from: the songs of five albums nobody can see cost five albums somebody
  // can.
  starredAlbums.forEach((a) => albumIds.add(a.id));
  shelves.forEach((shelf) => shelf.albums.forEach((a) => albumIds.add(a.id)));

  tree['lib:artists'] = starred.artists.map(artistNode);

  // Home, in the order chosen. By default two things that need no choosing and
  // then the records themselves. Shuffle plays on the tap: it is a leaf, not a
  // folder, and nothing is fetched for it until somebody presses it.
  const shelf = (title: string, nodes: CarNode[]) =>
    nodes.slice(0, HOME_SHELF_SIZE).map((n) => ({ ...n, group: title }));
  tree['tab:home'] = homeOn.flatMap((key): CarNode[] => {
    switch (key) {
      case 'shuffle':
        return [{ id: SHUFFLE_ID, title: tg('Shuffle'), artworkUrl: icon('ic_car_shuffle'), playable: true }];
      case 'favorites':
        return [favoritesNode];
      case 'recent':
        return shelf(tg('Recently played'), tree['tab:recents']);
      case 'playlists':
        return shelf(tg('Playlists'), tree['lib:playlists'].filter((n) => n !== favoritesNode));
      case 'albums':
        return shelf(tg('Albums'), tree['lib:albums']);
      case 'artists':
        return shelf(tg('Artists'), tree['lib:artists']);
      default: {
        const own = shelves.find((s) => s.key === key);
        return own ? shelf(own.title, own.albums.map(albumNode)) : [];
      }
    }
  });

  // Marked for what it is: the lists, and none of the songs inside them. The
  // native side lays it over the tree it already has rather than taking it for
  // the whole library.
  if (!deep) return { nodes: tree, partial: true, profile };

  const failedBefore = failures;
  // The songs of each playlist, so they can be browsed and not only played
  // whole. Capped like everything else here: a car that is never plugged in
  // should not cost a request per playlist on every launch (#50). The cap
  // follows the order they are shown in, so what it pays for is what a driver
  // sees first and not whatever the server happened to send first.
  await mapConcurrent(
    byLastPlayed(playlists, (p) => `/playlist/${p.id}`)
      .slice(0, MAX_PREFETCH_PLAYLISTS)
      .map((p) => p.id),
    concurrency(),
    (id) => fillPlaylist(tree, id, profile),
  );

  // Prefetch songs for each album (to browse them in the car), up to a point.
  // Measured on a real account: fifty eight favourite artists meant six
  // hundred and forty four album requests in a single minute, plus their top
  // songs, every time the app opened. What a car needs at hand is the top of
  // each list; the rest can be empty until someone asks for it (#50).
  await mapConcurrent(Array.from(albumIds).slice(0, MAX_PREFETCH_ALBUMS), concurrency(), (id) =>
    fillAlbum(tree, id, profile),
  );

  // Prefetch for starred artists: top songs + albums (and their tracks).
  await mapConcurrent(starred.artists.slice(0, MAX_PREFETCH_ARTISTS).map((a) => a.id), concurrency(), (id) =>
    fillArtist(tree, id, profile),
  );

  return { nodes: tree, profile, failed: failures > failedBefore };
}

// ── The songs inside one collection ──────────────────────────────────────────

async function fillAlbum(tree: Record<string, CarNode[]>, id: string, profile: string): Promise<void> {
  if (profile !== profileScopeId()) return;
  const parent = `album:${id}`;
  try {
    const { songs } = await albumDetail(id);
    if (profile !== profileScopeId()) return;
    tree[parent] = songs.map((s) => songNode(s, parent));
    parentTracks.set(parent, tree[parent].map((n) => n.id));
  } catch {
    failures += 1;
    tree[parent] = [];
  }
}

/** One requested album, using the same online/offline data and query cache as
 * the phone. Errors propagate: a failed request is not an empty album. */
export async function buildAlbumChildren(parentId: string, profile: string): Promise<CarTree | null> {
  if (!parentId.startsWith('album:') || !parentId.slice(6) || profile !== profileScopeId()) return null;
  const { songs } = await albumDetail(parentId.slice(6));
  // Check before mutating the tap-resolution maps, not just before publishing.
  if (profile !== profileScopeId()) return null;
  if (profile !== mapsProfile) {
    songById.clear();
    parentTracks.clear();
    nodeTitles.clear();
    mapsProfile = profile;
  }
  const children = songs.map((song) => songNode(song, parentId));
  parentTracks.set(parentId, children.map((node) => node.id));
  return { nodes: { [parentId]: children }, partial: true, profile };
}

async function fillPlaylist(tree: Record<string, CarNode[]>, id: string, profile: string): Promise<void> {
  if (profile !== profileScopeId()) return;
  const parent = `playlist:${id}`;
  try {
    const { songs } = await playlistDetail(id);
    if (profile !== profileScopeId()) return;
    tree[parent] = songs.map((s) => songNode(s, parent));
    parentTracks.set(parent, tree[parent].map((n) => n.id));
  } catch {
    failures += 1;
    tree[parent] = [];
  }
}

/** Top songs and albums, and the songs of the first few of those. */
async function fillArtist(
  tree: Record<string, CarNode[]>,
  id: string,
  profile: string,
  albumsToFill = MAX_ARTIST_ALBUMS,
): Promise<void> {
  if (profile !== profileScopeId()) return;
  const parent = `artist:${id}`;
  try {
    const { artist, albums } = await data.getArtist(id);
    if (profile !== profileScopeId()) return;
    const top = artist.name ? await data.getTopSongs(artist.name, 10, id).catch(() => [] as Song[]) : [];
    if (profile !== profileScopeId()) return;
    const children: CarNode[] = [...top.map((s) => songNode(s, parent)), ...albums.map(albumNode)];
    tree[parent] = children;
    parentTracks.set(parent, children.filter((n) => n.playable).map((n) => n.id));
    for (const a of albums.slice(0, albumsToFill)) {
      if (!tree[`album:${a.id}`]) await fillAlbum(tree, a.id, profile);
    }
  } catch {
    failures += 1;
    tree[parent] = [];
  }
}

/**
 * The songs of whatever was played last, and nothing else, as a partial tree.
 *
 * Starting an album used to rebuild the whole tree: around seventy albums and
 * fifteen artists asked again each time, since the cache had gone stale. What
 * moved is the top of Recents, so that is all this fills.
 */
export async function buildLatestRecent(): Promise<CarTree | null> {
  const profile = profileScopeId();
  // The lists of another account are still on their way; they clear the maps.
  if (profile !== mapsProfile) return null;
  const latest = recentNodes()[0];
  if (!latest) return null;
  const tree: Record<string, CarNode[]> = {};
  const [kind, ...rest] = latest.id.split(':');
  const id = rest.join(':');
  if (kind === 'album') await fillAlbum(tree, id, profile);
  else if (kind === 'playlist') await fillPlaylist(tree, id, profile);
  else if (kind === 'artist') await fillArtist(tree, id, profile);
  return { nodes: tree, partial: true, profile };
}

// ── Playback resolution on car tap ───────────────────────────────────────────

function songIdFromTrackMediaId(mediaId: string): string {
  // format: track|<parentId>|<songId>
  return mediaId.split('|').slice(2).join('|');
}

/**
 * Where a car started playing from, in the app's own terms: the href of the
 * screen that collection has on the phone, and what it is called.
 *
 * Handed to `playQueue`, which is what writes the source down as recently
 * played. Without it a car left no trace at all: the Recents tab is built out
 * of exactly that store, so for anyone who only ever plays from the car it
 * stayed empty no matter how much they listened.
 */
function sourceOf(collectionId: string | undefined): [string, string] | [] {
  if (!collectionId) return [];
  if (collectionId === 'favorites') return [tg('Favorites'), '/favorites'];
  const [prefix, ...rest] = collectionId.split(':');
  const id = rest.join(':');
  if (!id || (prefix !== 'album' && prefix !== 'playlist' && prefix !== 'artist')) return [];
  return [nodeTitles.get(collectionId) ?? '', `/${prefix}/${id}`];
}

/**
 * Handles a car tap: if it's a track within a collection, queues the whole
 * collection starting from the tapped one; if it's an album/playlist/artist/favorites,
 * plays everything.
 */
export async function handleBrowsePlay(mediaId: string, parentId?: string): Promise<void> {
  const store = usePlayerStore.getState();

  // Asked for only now, which is the point of it: a shelf of random albums
  // would have to be fetched on every rebuild to sit there unplayed. No source
  // href goes with it, because there is no screen to go back to and a handful
  // of songs picked at random is not a thing to list among the recents.
  if (mediaId === SHUFFLE_ID) {
    const songs = await data.getRandomSongs(SHUFFLE_SONGS).catch(() => [] as Song[]);
    if (songs.length > 0) await store.playQueue(songs, 0, tg('Shuffle'));
    return;
  }

  if (mediaId.startsWith('track|')) {
    const parts = mediaId.split('|');
    const parent = parts[1] || parentId;
    const songId = parts.slice(2).join('|');
    // Native children can survive a process restart while the JS tap maps do
    // not. Resolve that list before selecting a track from its saved one.
    const profile = profileScopeId();
    // Tapped before the first build: the car draws the tree it kept from last
    // time, and the tap did nothing.
    if (mapsProfile === null) await buildBrowseTree(false).catch(() => null);
    if (profile !== mapsProfile || profile !== profileScopeId()) return;
    if (parent && !parentTracks.has(parent)) {
      if (parent.startsWith('album:')) await buildAlbumChildren(parent, profile).catch(() => null);
      else if (parent.startsWith('playlist:')) await fillPlaylist({}, parent.slice('playlist:'.length), profile);
      else if (parent.startsWith('artist:')) await fillArtist({}, parent.slice('artist:'.length), profile, 0);
      if (profile !== profileScopeId()) return;
    }
    const ids = parent ? parentTracks.get(parent) : undefined;
    if (ids && ids.length > 0) {
      const songs = ids
        .map((id) => songById.get(songIdFromTrackMediaId(id)))
        .filter((s): s is Song => !!s);
      const startIndex = Math.max(0, ids.indexOf(mediaId));
      if (songs.length > 0) {
        const [name, href] = sourceOf(parent);
        await store.playQueue(songs, Math.min(startIndex, songs.length - 1), name, href);
        return;
      }
    }
    const single = songById.get(songId);
    if (single) await store.playQueue([single], 0);
    return;
  }

  const [prefix, ...rest] = mediaId.split(':');
  const id = rest.join(':');
  let songs: Song[] = [];
  try {
    if (prefix === 'album') songs = (await albumDetail(id)).songs;
    else if (prefix === 'playlist') songs = (await playlistDetail(id)).songs;
    else if (prefix === 'favorites') songs = (await data.getStarred()).songs;
    else if (prefix === 'artist') {
      const { artist } = await data.getArtist(id);
      songs = artist.name ? await data.getTopSongs(artist.name, 20, id) : [];
    }
  } catch {
    songs = [];
  }
  if (songs.length > 0) {
    const [name, href] = sourceOf(mediaId);
    await store.playQueue(songs, 0, name, href);
  }
}
