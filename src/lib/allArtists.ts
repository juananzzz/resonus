/**
 * Every artist of the library, downloaded again only when the server has
 * scanned since. On a large library the list is several megabytes, and it used
 * to come down whole each time the screen was opened after five minutes.
 */
import { getScanStatus } from '@/api/backend';
import { getArtists, type Artist } from '@/api/data';
import { queryClient } from '@/lib/query';
import { profileScopeId, useAuthStore } from '@/store/auth';
import { enabledFolderIds } from '@/store/libraries';

export const ALL_ARTISTS = ['allArtists'];
/** Kept past the default five minutes, or there is nothing to reuse. */
export const ALL_ARTISTS_GC_MS = 30 * 60_000;

/** What the list in the cache was read against. */
let readAt: string | null = null;

/** What the list depends on, or null when the server does not say. */
async function stamp(): Promise<string | null> {
  const { auth, offline } = useAuthStore.getState();
  if (!auth || offline) return null;
  try {
    const scan = await getScanStatus(auth);
    if (scan.scanning || !scan.lastScan) return null;
    return [profileScopeId(), enabledFolderIds(auth)?.join(',') ?? '', scan.lastScan, scan.count].join('|');
  } catch {
    return null; // Jellyfin says it to administrators only.
  }
}

export async function loadAllArtists(): Promise<Artist[]> {
  const now = await stamp();
  const had = queryClient.getQueryData<Artist[]>(ALL_ARTISTS);
  if (now && now === readAt && had) return had;
  readAt = null;
  const artists = await getArtists();
  readAt = now;
  return artists;
}
