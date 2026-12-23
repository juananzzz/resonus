/**
 * Profile photos, kept on this phone. Navidrome and the Subsonic servers have
 * nowhere to store one (`getAvatar` is Gravatar or a placeholder), so each
 * profile's photo is a small square file of ours, keyed like everything else
 * the profile owns. Jellyfin has one per user: there the photo is also sent
 * to the server, and the server's stands in when this phone has none.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { create } from 'zustand';

import { primaryUrl } from '@/lib/serverUrls';
import { getItem, setItem } from '@/lib/storage';
import type { SubsonicAuth } from '@/api/subsonic';

const KEY = 'resonus.avatars';
const SIZE = 256;

/** The key a profile's photo is filed under; `null` is the local profile. */
export function avatarKey(auth: Pick<SubsonicAuth, 'serverUrl' | 'urls' | 'username'> | null): string {
  return auth ? `${primaryUrl(auth as SubsonicAuth)}|${auth.username}` : 'local';
}

interface AvatarsState {
  /** Profile key → file uri. */
  photos: Record<string, string>;
  /** Profile key → when its server picture last changed, to refetch it. */
  serverVersion: Record<string, number>;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  /**
   * Opens the gallery with a square crop. `'none'` when nothing was chosen,
   * `'local'` when a Jellyfin server would not take it.
   */
  pick: (key: string, auth?: SubsonicAuth | null) => Promise<'none' | 'saved' | 'local'>;
  remove: (key: string, auth?: SubsonicAuth | null) => Promise<void>;
}

function save(photos: Record<string, string>) {
  void setItem(KEY, JSON.stringify(photos));
}

export const useAvatars = create<AvatarsState>((set, get) => ({
  photos: {},
  serverVersion: {},
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const raw = await getItem(KEY);
      set({ photos: raw ? JSON.parse(raw) : {}, hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
  pick: async (key, auth) => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    const asset = res.assets?.[0];
    if (res.canceled || !asset) return 'none';
    const context = ImageManipulator.manipulate(asset.uri);
    context.resize({ width: SIZE, height: SIZE });
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
    const dir = new Directory(Paths.document, 'avatars');
    if (!dir.exists) dir.create();
    // A new name each time, so the image cache never shows the old photo.
    const dest = new File(dir, `${Date.now()}.jpg`);
    new File(saved.uri).move(dest);
    const old = get().photos[key];
    const photos = { ...get().photos, [key]: dest.uri };
    set({ photos });
    save(photos);
    if (old) deleteFile(old);
    if (auth?.serverType !== 'jellyfin') return 'saved';
    try {
      const { setUserImage } = await import('@/api/jellyfin');
      await setUserImage(auth, await dest.base64());
      set({ serverVersion: { ...get().serverVersion, [key]: Date.now() } });
      return 'saved';
    } catch {
      return 'local';
    }
  },
  remove: async (key, auth) => {
    const old = get().photos[key];
    if (old) {
      const { [key]: _, ...photos } = get().photos;
      set({ photos });
      save(photos);
      deleteFile(old);
    }
    if (auth?.serverType !== 'jellyfin') return;
    try {
      const { setUserImage } = await import('@/api/jellyfin');
      await setUserImage(auth, null);
    } catch {
      // Offline or refused: the server keeps its picture, which shows again.
    }
    set({ serverVersion: { ...get().serverVersion, [key]: Date.now() } });
  },
}));

function deleteFile(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // A leftover file in our own folder is harmless.
  }
}
