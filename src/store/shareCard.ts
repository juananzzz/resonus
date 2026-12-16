/**
 * The song the share-as-image screen (`/share-card`) is drawing. Set from the
 * song menu right before the screen opens, the same way the share sheet gets
 * what it shares: a song menu can be opened on any song, not only the one
 * playing, so the screen cannot just read the player.
 */
import { create } from 'zustand';

import type { Song } from '@/api/backend';

interface ShareCardState {
  song: Song | null;
  open: (song: Song) => void;
}

export const useShareCard = create<ShareCardState>((set) => ({
  song: null,
  open: (song) => set({ song }),
}));
