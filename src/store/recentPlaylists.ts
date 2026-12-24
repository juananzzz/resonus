/**
 * The playlists songs were last added to, newest first, so the "Add to a
 * playlist" sheet has them on top. Per profile: ids mean nothing to another.
 */
import { create } from 'zustand';

import { hashKey } from '@/lib/localLibrary';
import { profileScopeGuard } from '@/lib/profileScope';
import { getItem, setItem } from '@/lib/storage';
import { profileScopeId } from '@/store/auth';

const KEY = 'resonus.recentPlaylists';
/** More than the sheet shows: some may have been deleted, or be the one open. */
const MAX = 10;

const storageKey = () => `${KEY}.${hashKey(profileScopeId())}`;
const scope = profileScopeGuard();

interface RecentPlaylistsState {
  ids: string[];
  touch: (id: string) => void;
  hydrate: () => Promise<void>;
}

export const useRecentPlaylists = create<RecentPlaylistsState>((set, get) => ({
  ids: [],

  touch: (id) => {
    const key = storageKey();
    // Not read yet, or another profile's: writing would replace what is saved.
    if (!scope.owns(key)) return;
    const ids = [id, ...get().ids.filter((x) => x !== id)].slice(0, MAX);
    set({ ids });
    void setItem(key, JSON.stringify(ids));
  },

  hydrate: async () => {
    const key = storageKey();
    const token = scope.start();
    let ids: string[] = [];
    try {
      const saved: unknown = JSON.parse((await getItem(key)) ?? '[]');
      if (Array.isArray(saved)) ids = saved.filter((x): x is string => typeof x === 'string');
    } catch {
      // Starts empty.
    }
    if (scope.accept(token, key)) set({ ids });
  },
}));
