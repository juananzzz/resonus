import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { Album } from '@/api/data';
import { profileScopeId, useAuthStore } from '@/store/auth';
import { getDownloadShelf, useDownloads } from '@/store/downloads';

/**
 * What the downloads say about an album. Dimming and hiding are for a
 * server account offline; on the local profile everything is on the phone.
 */
export function useAlbumAvailability() {
  // Not the number of files: that moves with the last song, before the catalog
  // is read again, and the answer kept was the one from before it.
  const revision = useDownloads((s) => s.revision);
  const offline = useAuthStore((s) => s.offline && !!s.auth);
  const profile = profileScopeId();
  const { data: shelf } = useQuery({
    queryKey: ['downloadShelf', profile, revision],
    queryFn: async () =>
      new Map((await getDownloadShelf()).albums.map((a) => [a.id, a.songCount ?? 0])),
    staleTime: Infinity,
    // Kept while the next is read, or every ↓ blinks with each song that lands.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === profile ? prev : undefined),
  });
  return useMemo(
    () => ({
      downloaded: (a: Album) => (shelf?.get(a.id) ?? 0) >= (a.songCount || Infinity),
      unavailable: (a: Album) => offline && !!shelf && !shelf.has(a.id),
    }),
    [shelf, offline],
  );
}
