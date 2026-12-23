/**
 * Whether a multi-select bar is up somewhere. While one is, the mini player
 * steps aside and the bar takes its place: two cards stacked at the bottom
 * covered the end of the list, and nobody needs the mini player while
 * choosing songs. A count, not a flag, so a bar leaving as another arrives
 * does not bring the mini player back under it.
 */
import { create } from 'zustand';

interface SelectionBarState {
  open: number;
  add: () => void;
  remove: () => void;
}

export const useSelectionBar = create<SelectionBarState>((set) => ({
  open: 0,
  add: () => set((s) => ({ open: s.open + 1 })),
  remove: () => set((s) => ({ open: Math.max(0, s.open - 1) })),
}));

export function useSelectionBarUp(): boolean {
  return useSelectionBar((s) => s.open > 0);
}
