import { useCallback } from 'react';

import { albumTitle } from '@/lib/albumVersion';
import { useSettings } from '@/store/settings';

/** `albumTitle` with the listener's setting for where the version goes. */
export function useAlbumTitle(): (album: { name: string; version?: string }) => string {
  const mode = useSettings((s) => s.albumVersion);
  return useCallback((album) => albumTitle(album, mode), [mode]);
}
