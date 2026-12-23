/** Which page of the Jam sheet is open. One sheet for all of it, in the root layout. */
import { create } from 'zustand';

import { useJam } from './jam';

export type JamPage = 'start' | 'join' | 'invite' | 'people' | 'rules' | 'delay' | 'end';

interface JamSheetState {
  page: JamPage | null;
  /** The code a link or a card brought, already typed. */
  code: string;
  open: (page: JamPage, code?: string) => void;
  close: () => void;
}

export const useJamSheet = create<JamSheetState>((set) => ({
  page: null,
  code: '',
  open: (page, code = '') => set({ page, code }),
  close: () => set({ page: null }),
}));

/** The player's button: the way in, or who is in it. */
export function openJamSheet() {
  useJamSheet.getState().open(useJam.getState().role === 'off' ? 'start' : 'people');
}
