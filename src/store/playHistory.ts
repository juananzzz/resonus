/**
 * Play history: list of listened songs, most recent first and no duplicates (if
 * you play one again, it moves to the top). Persisted per profile (each server
 * and local mode have their own history) to avoid mixing songs the other
 * profile can't play. Feeds the Activity / History screen.
 */
import { create } from 'zustand';

import { type Song } from '@/api/subsonic';
import { safeKey } from '@/lib/queue';
import { primaryUrl } from '@/lib/serverUrls';
import { commaArtistsIn } from '@/lib/artistSeparators';
import { deleteItem, getItem, setItem } from '@/lib/storage';
import { useAuthStore } from './auth';

/** Old history key, shared across profiles (migrated). */
const LEGACY_KEY = 'resonus.playHistory';
const MAX = 100;

/**
 * Whose history this is. The account first, and the mode not at all: the songs
 * an account plays are its songs whether or not there was a connection at the
 * time, and they play the same either way.
 *
 * Asking about the mode first put every account's offline listening into one
 * shared bucket, which is the mixing this was meant to avoid, and it moved the
 * key under the app's feet: nothing re-reads the history when the mode changes,
 * so the next song played wrote what was already in memory into the other
 * profile's bucket. Only a local profile, which has no account, keeps that key,
 * and it is the one it always had.
 */
function storageKey(): string {
  const { auth } = useAuthStore.getState();
  if (auth) return `resonus.playHistory.server.${safeKey(primaryUrl(auth))}.${safeKey(auth.username)}`;
  if (useAuthStore.getState().offline) return 'resonus.playHistory.offline';
  return LEGACY_KEY;
}

export interface HistoryEntry {
  song: Song;
  /** Time of last play (ms). */
  playedAt: number;
}

interface PlayHistoryState {
  entries: HistoryEntry[];
  hydrated: boolean;
  record: (song: Song) => void;
  /** Clears the history. Returns the function that restores it (for the «Undo»
   *  toast), or nothing if it was already empty. */
  clear: () => (() => void) | undefined;
  hydrate: () => Promise<void>;
}

/** The key the entries in memory belong to. */
let currentKey = '';
/** Has that key been read off disk? Until then memory only holds what played
 *  since the app opened, and writing it would replace the saved history. */
let loaded = false;
let reading: Promise<void> | null = null;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let unsaved: { key: string; entries: HistoryEntry[] } | null = null;

function flushSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  if (unsaved) void setItem(unsaved.key, JSON.stringify(unsaved.entries));
  unsaved = null;
}

function scheduleSave(key: string, entries: HistoryEntry[]) {
  if (saveTimer) clearTimeout(saveTimer);
  unsaved = { key, entries };
  saveTimer = setTimeout(flushSave, 1000);
}

/** `newer` on top of `older`, each song once. */
function merged(newer: HistoryEntry[], older: HistoryEntry[]): HistoryEntry[] {
  const ids = new Set(newer.map((e) => e.song.id));
  return [...newer, ...older.filter((e) => !ids.has(e.song.id))].slice(0, MAX);
}

function parsed(raw: string | null): HistoryEntry[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw) as HistoryEntry[];
  } catch {
    return [];
  }
}

export const usePlayHistory = create<PlayHistoryState>((set, get) => {
  /**
   * Whoever is in memory belongs to whoever was signed in when it was read.
   * Writing them under another profile's key is how one profile's listening
   * ends up in another's history, so a change of profile starts over here.
   */
  function enter(key: string) {
    if (currentKey === key) return;
    flushSave();
    currentKey = key;
    loaded = false;
    reading = null;
    if (get().entries.length > 0) set({ entries: [] });
  }

  async function read(key: string) {
    let raw = await getItem(key);
    // Migration: the old history was global; the active profile inherits it
    // on first launch and the shared key is deleted.
    if (!raw && key !== LEGACY_KEY) {
      raw = await getItem(LEGACY_KEY);
      if (raw) {
        await setItem(key, raw);
        await deleteItem(LEGACY_KEY);
      }
    }
    // The profile changed meanwhile, or a clear got in first.
    if (currentKey !== key || loaded) return;
    const saved = parsed(raw);
    // Saved before answers had their artists joined with commas: the old
    // " • " is rewritten as it is read (see `artistSeparators`).
    commaArtistsIn(saved);
    // Something may have played while this was being read.
    const played = get().entries;
    const entries = merged(played, saved);
    loaded = true;
    set({ entries, hydrated: true });
    if (played.length > 0) scheduleSave(key, entries);
  }

  return {
    entries: [],
    hydrated: false,

    record: (song) => {
      if (!song?.id) return;
      const key = storageKey();
      enter(key);
      const entries = merged([{ song, playedAt: Date.now() }], get().entries);
      set({ entries });
      if (loaded) scheduleSave(key, entries);
      else void get().hydrate();
    },

    clear: () => {
      const key = storageKey();
      enter(key);
      const prev = get().entries;
      if (prev.length === 0) return undefined;
      loaded = true;
      set({ entries: [] });
      scheduleSave(key, []);
      return () => {
        // Undone from another profile: these are not its songs.
        if (currentKey !== key) return;
        // Preserve anything that played while the toast was visible.
        const entries = merged(get().entries, prev);
        set({ entries });
        scheduleSave(key, entries);
      };
    },

    // Once read, memory is ahead of the disk (saves wait a second), so asking
    // again for the same profile keeps it.
    hydrate: () => {
      const key = storageKey();
      enter(key);
      if (loaded) return Promise.resolve();
      if (reading) return reading;
      const run: Promise<void> = read(key)
        // Storage would not answer: nothing is written over it, and the next
        // song or screen tries again.
        .catch(() => set({ hydrated: true }))
        .finally(() => {
          if (reading === run) reading = null;
        });
      reading = run;
      return run;
    },
  };
});
