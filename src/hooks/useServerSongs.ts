import { useQuery } from '@tanstack/react-query';

import { getScanStatus } from '@/api/backend';
import { countSongs } from '@/api/navidrome';
import { useAuthStore } from '@/store/auth';
import { enabledFolderIds, useLibraries } from '@/store/libraries';

/**
 * The server's scan, and how many songs it has in the libraries turned on
 * here. The scan counts the whole server, whatever is hidden in the app (#415).
 */
export function useServerSongs(enabled: boolean) {
  const auth = useAuthStore((s) => s.auth);
  const scan = useQuery({
    queryKey: ['scanStatus'],
    queryFn: () => getScanStatus(auth!),
    enabled: !!auth && enabled,
    // While the server is scanning, the count refreshes itself.
    refetchInterval: (query) => (query.state.data?.scanning ? 2000 : false),
  });
  const libraries = useLibraries(() => enabledFolderIds(auth)?.join(','));
  const some = !!auth && auth.serverType === 'navidrome' && !!libraries;
  const own = useQuery({
    // The scan's own total is in the key: a scan that finds music asks again.
    queryKey: ['songCount', libraries, scan.data?.count],
    queryFn: () => countSongs(auth!, libraries!.split(',')),
    enabled: enabled && some && !!scan.data && !scan.data.scanning,
    retry: false,
  });
  // The server's total when it cannot say it by library, and nothing meanwhile:
  // a wrong number that corrects itself reads as music going missing.
  const songs = !some || own.isError ? scan.data?.count : own.data;
  return { scan: scan.data, songs, refetch: scan.refetch };
}
