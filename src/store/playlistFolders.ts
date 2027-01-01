/** The playlist folders of the active profile (see `@/lib/playlistFolders`). */
import { create } from 'zustand';

import type { Playlist } from '@/api/subsonic';
import { hashKey } from '@/lib/localLibrary';
import type { Remap } from '@/lib/navidromeRemap';
import { moveTo, parseFolders, remapFolders, type PlaylistFolder } from '@/lib/playlistFolders';
import { profileScopeGuard } from '@/lib/profileScope';
import { mergeFolders } from '@/lib/settingsExtras';
import { getItem, setItem } from '@/lib/storage';
import { profileScopeId } from '@/store/auth';

const KEY = 'resonus.playlistFolders';
const scope = profileScopeGuard();

function foldersKey(): string {
  return `${KEY}.${hashKey(profileScopeId())}`;
}

interface FoldersState {
  folders: PlaylistFolder[];
  /** Returns the new folder's id. */
  create: (name: string, playlistId?: string) => string;
  rename: (id: string, name: string) => void;
  /** Its playlists go back to the library. Returns what undoes it. */
  remove: (id: string) => () => void;
  /** Into a folder, or out of any with null. */
  move: (playlistId: string, folderId: string | null) => void;
  /** Adds the ones of an exported file. */
  add: (saved: PlaylistFolder[]) => void;
  remapIds: (f: Remap) => void;
  hydrate: () => Promise<void>;
}

export const usePlaylistFolders = create<FoldersState>((set, get) => {
  /** Never over another profile's (see `profileScopeGuard`). */
  function put(folders: PlaylistFolder[]) {
    const key = foldersKey();
    if (!scope.owns(key)) return;
    set({ folders });
    void setItem(key, JSON.stringify(folders));
  }
  return {
    folders: [],

    create: (name, playlistId) => {
      const id = `folder-${Date.now().toString(36)}`;
      const folders = [...get().folders, { id, name, created: Date.now(), playlists: [] }];
      put(playlistId ? moveTo(folders, playlistId, id) : folders);
      return id;
    },

    rename: (id, name) => put(get().folders.map((f) => (f.id === id ? { ...f, name } : f))),

    remove: (id) => {
      const gone = get().folders.find((f) => f.id === id);
      const key = foldersKey();
      put(get().folders.filter((f) => f.id !== id));
      return () => {
        if (!gone || foldersKey() !== key) return;
        // Whatever was filed somewhere else meanwhile stays there.
        const taken = new Set(get().folders.flatMap((f) => f.playlists));
        put([...get().folders, { ...gone, playlists: gone.playlists.filter((p) => !taken.has(p)) }]);
      };
    },

    move: (playlistId, folderId) => put(moveTo(get().folders, playlistId, folderId)),

    add: (saved) => put(mergeFolders(get().folders, saved)),

    remapIds: (f) => put(remapFolders(get().folders, f)),

    hydrate: async () => {
      const key = foldersKey();
      const token = scope.start();
      try {
        const raw = await getItem(key);
        if (scope.accept(token, key)) set({ folders: parseFolders(raw) });
      } catch {
        if (scope.accept(token, key)) set({ folders: [] });
      }
    },
  };
});

/** Which of the folder sheets is open. */
type FolderSheet =
  | { kind: 'menu'; folderId: string }
  | { kind: 'move'; playlist: Playlist }
  | { kind: 'add'; folderId: string };

export const useFolderSheet = create<{
  sheet: FolderSheet | null;
  open: (sheet: FolderSheet) => void;
  close: () => void;
}>((set) => ({
  sheet: null,
  open: (sheet) => set({ sheet }),
  close: () => set({ sheet: null }),
}));
