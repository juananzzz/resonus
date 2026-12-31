/**
 * What the server says is playing (`getNowPlaying`), asked again while the
 * screen is in front. One query for everything on Home that shows it, so the
 * card and the row of other users don't each ask on their own.
 */
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getNowPlaying } from '@/api/backend';
import { CLIENT_NAME } from '@/api/subsonic';
import { ownReports } from '@/lib/ownReports';
import { useAuthStore } from '@/store/auth';

/** How often Home asks while it is on screen. */
const POLL_MS = 20_000;

export function useNowPlaying() {
  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const query = useQuery({
    queryKey: ['nowPlaying'],
    queryFn: async () => {
      const [entries, own] = await Promise.all([getNowPlaying(auth!), ownReports()]);
      // This phone's entry about a song it is no longer on (see `ownReports`).
      // Only under this user's name: somebody else's Resonus can be on it too.
      return entries.filter(
        (e) => e.username !== auth!.username || e.playerName !== CLIENT_NAME || !own.has(e.song.id),
      );
    },
    enabled: !!auth && !offline && auth.serverType !== 'jellyfin',
    staleTime: POLL_MS,
    // What shows this can do without it, so none of the retries a list gets.
    retry: false,
    refetchInterval: focused ? POLL_MS : false,
  });
  return { ...query, focused };
}
