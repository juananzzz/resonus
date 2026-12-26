/**
 * The artists and albums this profile has rated, kept on the phone.
 *
 * A song says its own rating but not its artist's or its album's, and asking
 * the server for those song by song is out of the question. So both lists are
 * read whole, now and then, and looking a song up costs nothing. Songs rated
 * here are remembered for the session only, because the copies of them in the
 * app's caches still carry the old rating.
 *
 * Nothing is asked for while the setting is off. See `lib/unwanted.ts` for
 * what is done with it.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { listRated } from '@/api/navidrome';
import { isManualOffline } from '@/api/netGate';
import { getAlbumList, getArtists, type Album, type Song, type SubsonicAuth } from '@/api/subsonic';
import { hashKey } from '@/lib/localLibrary';
import { bump } from '@/lib/perfLog';
import { albumIsLow, artistIsLow, forShuffle, mergeRatings, songIsLow, type Ratings } from '@/lib/unwanted';
import { profileScopeId, useAuthStore } from './auth';
import { useOfflineQueue } from './offlineQueue';
import { useSettings } from './settings';

/** How long a reading is good for: ratings made on this phone are noted as
 *  they happen, so this only waits for the ones made somewhere else. */
const STALE_MS = 60 * 60 * 1000;
/** After a reading that failed. */
const RETRY_MS = 5 * 60 * 1000;
/** Out of the way of a cold start, when there is a saved reading to go by. */
const START_DELAY_MS = 6000;
const PAGE = 500;
const MAX_PAGES = 20;

export type RatedKind = 'artist' | 'album' | 'song';

/** The file of one profile, named by its hash (`deleteProfileData` removes it). */
export function ratingsFile(scope: string): string {
  return `${FileSystem.documentDirectory}ratings-${scope}.json`;
}

interface RatingsState extends Ratings {
  /** The profile these belong to (hashed), null before the first read. */
  scope: string | null;
  /** When the server was last read, 0 for never. */
  readAt: number;
  /** A rating set on this phone. */
  note: (kind: RatedKind, id: string, rating: number) => void;
}

const NONE = { artists: {}, albums: {}, songs: {}, readAt: 0 };

const scopeNow = () => hashKey(profileScopeId());

const PART = { artist: 'artists', album: 'albums', song: 'songs' } as const;

/** Artists and albums rated here, and when: what a reading that was already
 *  on its way must not undo. */
let noted = new Map<string, number>();

export const useRatings = create<RatingsState>((set, get) => ({
  ...NONE,
  scope: null,
  note: (kind, id, rating) => {
    const part = PART[kind];
    // Kept when set back to none too: the copies in the app's caches still
    // carry the old rating, and this has to win over it.
    set({ [part]: { ...get()[part], [id]: rating } } as Pick<RatingsState, typeof part>);
    if (kind === 'song') return;
    noted.set(id, Date.now());
    save();
  },
}));

let writing: Promise<void> = Promise.resolve();

function save() {
  writing = writing.then(async () => {
    const { scope, artists, albums, readAt } = useRatings.getState();
    if (!scope || scope !== scopeNow()) return;
    try {
      await FileSystem.writeAsStringAsync(ratingsFile(scope), JSON.stringify({ artists, albums, readAt }));
    } catch {
      // Read from the server again next time.
    }
  });
}

const numbers = (raw: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, n] of Object.entries(raw)) if (typeof n === 'number' && n > 0) out[id] = n;
  return out;
};

let loading: { scope: string; done: Promise<void> } | null = null;

/** Brings in this profile's saved reading. */
function hydrate(): Promise<void> {
  const scope = scopeNow();
  if (useRatings.getState().scope === scope) return Promise.resolve();
  if (loading?.scope === scope) return loading.done;
  const done = (async () => {
    let saved: Partial<RatingsState> = {};
    try {
      const raw = await FileSystem.readAsStringAsync(ratingsFile(scope));
      saved = (JSON.parse(raw) as Partial<RatingsState>) ?? {};
    } catch {
      // None yet.
    }
    if (scopeNow() !== scope) return;
    noted = new Map();
    useRatings.setState({
      ...NONE,
      scope,
      artists: numbers(saved.artists),
      albums: numbers(saved.albums),
      readAt: typeof saved.readAt === 'number' ? saved.readAt : 0,
    });
  })().finally(() => {
    if (loading?.done === done) loading = null;
  });
  loading = { scope, done };
  return done;
}

/** Every rated item of a kind from Subsonic's own lists, or null when the
 *  server does not say. */
async function fromSubsonic(auth: SubsonicAuth, kind: 'artist' | 'album'): Promise<Record<string, number> | null> {
  const out: Record<string, number> = {};
  if (kind === 'artist') {
    for (const a of await getArtists(auth)) if (a.userRating) out[a.id] = a.userRating;
    // Nobody rated, or a server that leaves the field out: no telling.
    return Object.keys(out).length > 0 ? out : null;
  }
  for (let page = 0; page < MAX_PAGES; page++) {
    const albums = await getAlbumList(auth, 'highest', PAGE, page * PAGE);
    if (page === 0 && !albums.some((a) => a.userRating)) return null;
    let last = albums.length < PAGE;
    for (const a of albums) {
      // Best first: from the first one without a rating on, none has.
      if (!a.userRating) last = true;
      else out[a.id] = a.userRating;
    }
    if (last) break;
  }
  return out;
}

async function rated(auth: SubsonicAuth, kind: 'artist' | 'album'): Promise<Record<string, number> | null> {
  if (auth.serverType === 'navidrome' && (auth.ndPassword || auth.password)) {
    try {
      return await listRated(auth, kind);
    } catch {
      bump('ratings · native failed');
    }
  }
  return fromSubsonic(auth, kind);
}

let reading: { scope: string; done: Promise<void> } | null = null;
/** When the last reading of a profile failed. */
let failed: { scope: string; at: number } | null = null;

const filterOn = () => useSettings.getState().hideRatedUpTo > 0;

/** Reads the ratings again when the ones here are old. */
async function refresh(): Promise<void> {
  if (!filterOn()) return;
  await hydrate();
  const { auth, offline } = useAuthStore.getState();
  const scope = scopeNow();
  const { readAt, scope: loaded } = useRatings.getState();
  if (!auth || offline || isManualOffline() || auth.serverType === 'jellyfin' || loaded !== scope) return;
  if (Date.now() - readAt < STALE_MS) return;
  if (failed?.scope === scope && Date.now() - failed.at < RETRY_MS) return;
  if (reading?.scope === scope) return reading.done;
  const done = (async () => {
    const startedAt = Date.now();
    const [artists, albums] = await Promise.all(
      (['artist', 'album'] as const).map((k) =>
        rated(auth, k).then(
          (r) => ({ ok: true, r }),
          () => ({ ok: false, r: null }),
        ),
      ),
    );
    if (scopeNow() !== scope || useRatings.getState().scope !== scope) return;
    const mine = new Set(Object.keys(useOfflineQueue.getState().data.ratings ?? {}));
    for (const [id, at] of noted) if (at >= startedAt - 5000) mine.add(id);
    const ok = artists.ok && albums.ok;
    failed = ok ? null : { scope, at: Date.now() };
    const st = useRatings.getState();
    useRatings.setState({
      artists: mergeRatings(st.artists, artists.r, mine),
      albums: mergeRatings(st.albums, albums.r, mine),
      ...(ok ? { readAt: Date.now() } : {}),
    });
    save();
  })().finally(() => {
    if (reading?.done === done) reading = null;
  });
  reading = { scope, done };
  return done;
}

/**
 * Called before picking songs. Waits only for the first reading of a profile,
 * and not for long: with no idea of who is rated low the pick would be wrong,
 * and any later reading can catch up by itself.
 */
export async function ratingsReady(): Promise<void> {
  if (!filterOn()) return;
  await hydrate();
  const run = refresh().catch(() => {});
  if (useRatings.getState().readAt > 0) return;
  await Promise.race([run, new Promise<void>((r) => setTimeout(r, 4000))]);
}

// ── Asking ──────────────────────────────────────────────────────────────────

const max = () => useSettings.getState().hideRatedUpTo;

/** Whether the app may offer this song by itself (see `songIsLow` for `spare`). */
export function songWanted(song: Song, spare?: string): boolean {
  const m = max();
  return m <= 0 || !songIsLow(song, useRatings.getState(), m, spare);
}

export function albumWanted(album: Album): boolean {
  const m = max();
  return m <= 0 || !albumIsLow(album, useRatings.getState(), m);
}

export function artistWanted(artist: { id: string; userRating?: number }): boolean {
  const m = max();
  return m <= 0 || !artistIsLow(artist, useRatings.getState(), m);
}

/** A list about to be shuffled, without what is rated low. */
export function songsToShuffle(songs: Song[]): Song[] {
  return forShuffle(songs, useRatings.getState(), max());
}

/**
 * For a screen that leaves the unwanted out: redraws it when that changes.
 * The value is new for every change, to be a dependency of what is computed.
 */
export function useUnwantedKey(): string {
  const limit = useSettings((s) => s.hideRatedUpTo);
  const artists = useRatings((s) => (limit > 0 ? s.artists : null));
  const albums = useRatings((s) => (limit > 0 ? s.albums : null));
  const songs = useRatings((s) => (limit > 0 ? s.songs : null));
  return limit > 0 ? `${limit}|${stamp(artists)}|${stamp(albums)}|${stamp(songs)}` : '';
}

const stamps = new WeakMap<object, number>();
let nextStamp = 1;
function stamp(o: object | null): number {
  if (!o) return 0;
  let n = stamps.get(o);
  if (!n) stamps.set(o, (n = nextStamp++));
  return n;
}

/** One line for the Diagnostics report. */
export function ratingsStatus(): string {
  if (!filterOn()) return 'off';
  const { artists, albums, readAt } = useRatings.getState();
  const count = (r: Record<string, number>) => Object.values(r).filter((n) => n > 0 && n <= max()).length;
  const age = readAt ? `read ${Math.round((Date.now() - readAt) / 60_000)} min ago` : 'never read';
  return `up to ${max()} · ${count(artists)} artists, ${count(albums)} albums · ${age}${failed ? ' · last read failed' : ''}`;
}

// ── When ────────────────────────────────────────────────────────────────────

let timer: ReturnType<typeof setTimeout> | undefined;

/** The saved reading at once, and the server's when it is not in the way. */
function start() {
  void hydrate().then(() => {
    if (!filterOn()) return;
    clearTimeout(timer);
    timer = setTimeout(
      () => void refresh().catch(() => {}),
      useRatings.getState().readAt > 0 ? START_DELAY_MS : 0,
    );
  });
}

useAuthStore.subscribe((s, prev) => {
  if (s.auth !== prev.auth || s.offline !== prev.offline) start();
});
useSettings.subscribe((s, prev) => {
  if (s.hideRatedUpTo > 0 && s.hideRatedUpTo !== prev.hideRatedUpTo) start();
});
AppState.addEventListener('change', (state) => {
  if (state === 'active' && filterOn()) start();
});
// Signed in already by the time this was loaded.
if (useAuthStore.getState().auth) start();
